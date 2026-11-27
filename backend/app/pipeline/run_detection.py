import asyncio
import logging
from collections.abc import Callable
from itertools import product

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models import Answer, AnswerAnalysis, Question, Run
from app.providers import BaseProvider, ProviderAnswer, ProviderConfigurationError, ProviderError

from .answer_analysis import AnalysisContext, analyze_answer
from .llm import LLM, JsonObject

_logger = logging.getLogger(__name__)
SessionFactory = Callable[[], Session]
ProviderFactory = Callable[[str], BaseProvider]


def _start(sessions: SessionFactory, run_id: str) -> list[tuple[str, str]] | None:
    with sessions() as db, db.begin():
        claimed = db.execute(
            update(Run).where(Run.id == run_id, Run.status == "queued").values(status="running")
        )
        if not claimed.rowcount:
            return None
        run = db.get(Run, run_id)
        return [
            (row.id, row.text) for row in db.execute(
                select(Question.id, Question.text)
                .where(Question.question_set_id == run.question_set_id)
                .order_by(Question.position, Question.id)
            )
        ]


def _save_answer(
    sessions: SessionFactory, run_id: str, question_id: str, platform: str,
    sample: int, answer: ProviderAnswer,
) -> str:
    with sessions() as db, db.begin():
        row = Answer(
            run_id=run_id, question_id=question_id, platform=platform, sample=sample,
            text=answer.text, citations=answer.citations, raw=answer.raw, latency_ms=answer.latency_ms,
        )
        db.add(row)
        db.flush()
        return row.id


def _record_progress(
    sessions: SessionFactory, run_id: str, count: int, error: JsonObject | None,
    answer_id: str | None = None, analysis: JsonObject | None = None,
) -> None:
    with sessions() as db, db.begin():
        run = db.get(Run, run_id)
        run.progress_done += count
        if error is not None:
            run.errors = [*run.errors, error]
        if answer_id is not None and analysis is not None:
            db.add(AnswerAnalysis(answer_id=answer_id, **analysis))


def _finish(sessions: SessionFactory, run_id: str, status: str, error: str | None = None) -> None:
    with sessions() as db, db.begin():
        run = db.get(Run, run_id)
        if run is not None and run.status in {"queued", "running"}:
            run.status = status
            if error is not None:
                run.errors = [*run.errors, {"code": "run_interrupted", "message": error}]


async def execute_run(
    sessions: SessionFactory, run_id: str, platforms: list[str], samples: int,
    context: AnalysisContext, provider_factory: ProviderFactory, llm: LLM,
) -> None:
    # Serialize short database writes (including read-modify-write of progress/errors).
    write_lock = asyncio.Lock()

    async def write(operation, *args):
        async with write_lock:
            task = asyncio.create_task(asyncio.to_thread(operation, sessions, run_id, *args))
            try:
                return await asyncio.shield(task)
            except asyncio.CancelledError:
                await task
                raise

    async def record(*args) -> None:
        await write(_record_progress, *args)

    async def detect_platform(platform: str, questions: list[tuple[str, str]]) -> int:
        completed = 0
        try:
            provider = provider_factory(platform)
            concurrency = getattr(provider, "max_concurrency", 3)
            if not isinstance(concurrency, int) or concurrency < 1:
                raise ProviderConfigurationError(f"{platform}: concurrency must be a positive integer")
        except Exception as exc:
            message = str(exc) if isinstance(exc, ProviderError) else f"{platform}: adapter setup failed"
            await record(len(questions) * samples, {
                "code": "provider_unavailable", "platform": platform, "message": message,
            })
            return completed
        # Hold a slot through persistence and analysis so large runs don't enqueue
        # an unbounded number of pending tasks.
        slots = asyncio.Semaphore(concurrency)
        configuration_failed = False

        async def detect_sample(question_id: str, text: str, sample: int) -> None:
            nonlocal completed, configuration_failed
            try:
                if configuration_failed:
                    await record(1, None)
                    return
                details = {"platform": platform, "question_id": question_id, "sample": sample}
                try:
                    answer = await provider.ask(text)
                except ProviderConfigurationError as exc:
                    error = None if configuration_failed else {
                        **details, "code": "provider_unavailable", "message": str(exc),
                    }
                    configuration_failed = True
                    await record(1, error)
                    return
                except Exception as exc:
                    message = str(exc) if isinstance(exc, ProviderError) else f"{platform}: request failed"
                    await record(1, {**details, "code": "provider_unavailable", "message": message})
                    return

                answer_id = await write(_save_answer, question_id, platform, sample, answer)
                completed += 1
                analysis, message = await analyze_answer(llm, text, platform, answer, context)
                error = {**details, "code": "analysis_failed", "message": message} if message else None
                await record(1, error, answer_id, analysis)
            finally:
                slots.release()

        submitted = 0
        async with asyncio.TaskGroup() as group:
            for (question_id, text), sample in product(questions, range(1, samples + 1)):
                await slots.acquire()
                if configuration_failed:
                    slots.release()
                    break
                group.create_task(detect_sample(question_id, text, sample))
                submitted += 1
        skipped = len(questions) * samples - submitted
        if skipped:
            await record(skipped, None)
        return completed

    try:
        questions = await write(_start)
        if questions is None:
            return
        async with asyncio.TaskGroup() as group:
            workers = [group.create_task(detect_platform(platform, questions)) for platform in platforms]
        status = "done" if any(worker.result() for worker in workers) else "failed"
        await write(_finish, status)
    except asyncio.CancelledError:
        await write(_finish, "failed", "Detection worker stopped")
        raise
    except Exception:
        _logger.exception("Detection failed for run %s", run_id)
        await write(_finish, "failed", "Detection could not finish")
