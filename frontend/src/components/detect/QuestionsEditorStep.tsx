"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { QUESTION_STAGES } from "@/mocks/detect";
import type { Question, QuestionStage } from "@/types/detect";

let customQuestionCounter = 0;

function createCustomQuestionId(): string {
  customQuestionCounter += 1;
  return `q_custom_${customQuestionCounter}`;
}

interface QuestionsEditorStepProps {
  questions: Question[];
  loading: boolean;
  regenerating: boolean;
  onChangeQuestions: (next: Question[]) => void;
  onRegenerate: () => void;
  onBack: () => void;
  onSubmit: () => void;
}

export function QuestionsEditorStep({
  questions,
  loading,
  regenerating,
  onChangeQuestions,
  onRegenerate,
  onBack,
  onSubmit,
}: QuestionsEditorStepProps) {
  const t = useTranslations("detectPage.questionsStep");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    text: string;
    persona: string;
    stage: QuestionStage;
    branded: boolean;
  } | null>(null);

  const [addingStage, setAddingStage] = useState<QuestionStage | null>(null);
  const [newText, setNewText] = useState("");
  const [newPersona, setNewPersona] = useState("");
  const [newBranded, setNewBranded] = useState(false);

  const totalCount = questions.length;
  const brandedCount = questions.filter((q) => q.branded).length;
  const nonBrandedCount = totalCount - brandedCount;
  const nonBrandedPercent =
    totalCount === 0 ? 0 : Math.round((nonBrandedCount / totalCount) * 100);
  const isRatioHealthy = totalCount === 0 || nonBrandedPercent >= 80;

  const startEdit = (q: Question) => {
    setEditingId(q.id);
    setEditDraft({
      text: q.text,
      persona: q.persona,
      stage: q.stage,
      branded: q.branded,
    });
  };

  const saveEdit = () => {
    if (!editingId || !editDraft || !editDraft.text.trim()) return;
    onChangeQuestions(
      questions.map((q) =>
        q.id === editingId
          ? {
              ...q,
              text: editDraft.text.trim(),
              persona: editDraft.persona.trim() || q.persona,
              stage: editDraft.stage,
              branded: editDraft.branded,
            }
          : q
      )
    );
    setEditingId(null);
    setEditDraft(null);
  };

  const deleteQuestion = (id: string) => {
    if (editingId === id) {
      setEditingId(null);
      setEditDraft(null);
    }
    onChangeQuestions(questions.filter((q) => q.id !== id));
  };

  const openAddForm = (stage: QuestionStage) => {
    setAddingStage(stage);
    setNewText("");
    setNewPersona("");
    setNewBranded(stage === "brand_check");
  };

  const confirmAdd = (stage: QuestionStage) => {
    const trimmed = newText.trim();
    if (!trimmed) return;
    const nextQuestion: Question = {
      id: createCustomQuestionId(),
      text: trimmed,
      stage,
      persona: newPersona.trim() || t("defaultPersona"),
      branded: newBranded,
    };
    onChangeQuestions([...questions, nextQuestion]);
    setAddingStage(null);
    setNewText("");
    setNewPersona("");
  };

  return (
    <section
      aria-labelledby="questions-step-heading"
      className="rounded-[14px] border border-rule bg-card p-5 sm:p-7"
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-5">
        <div className="max-w-[40em]">
          <h2
            id="questions-step-heading"
            className="text-[22px] text-ink sm:text-[25px]"
          >
            {t("heading")}
          </h2>
          <p className="mt-1.5 text-[15px] text-slate">{t("lead")}</p>
        </div>
        <button
          type="button"
          disabled={regenerating || loading}
          onClick={onRegenerate}
          className="btn ghost !px-3.5 !py-2 !text-[13.5px]"
        >
          {regenerating ? t("regenerating") : t("regenerate")}
        </button>
      </div>

      {/* Summary Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-rule bg-paper px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[14px]">
          <span className="num font-semibold text-ink">
            {t("totalQuestions", { count: totalCount })}
          </span>
          <span className="num text-cite font-medium">
            {t("nonBrandedSummary", {
              count: nonBrandedCount,
              percent: nonBrandedPercent,
            })}
          </span>
          <span className="num text-slate">
            {t("brandedSummary", { count: brandedCount })}
          </span>
        </div>
        <p
          className={`text-[13px] ${
            isRatioHealthy ? "text-slate" : "font-medium text-absent"
          }`}
        >
          {isRatioHealthy ? t("nonBrandedOk") : t("nonBrandedWarn")}
        </p>
      </div>

      {/* 5 Decision Stage Groups */}
      <div className="grid gap-4">
        {QUESTION_STAGES.map((stage, stageIdx) => {
          const stageQuestions = questions.filter((q) => q.stage === stage);
          const stageTitle = t(`stages.${stage}.name`);
          const stageDesc = t(`stages.${stage}.desc`);

          return (
            <div
              key={stage}
              className="rounded-[12px] border border-rule bg-card p-4 sm:p-5"
            >
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-rule pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="num inline-flex h-5 w-5 items-center justify-center rounded-full bg-paper text-[12px] font-bold text-ink border border-rule">
                      {stageIdx + 1}
                    </span>
                    <h3 className="font-sans text-[16px] font-semibold text-ink">
                      {stageTitle}
                    </h3>
                  </div>
                  <p className="mt-0.5 text-[13px] text-slate">{stageDesc}</p>
                </div>
                <span className="num rounded-full border border-rule bg-paper px-2.5 py-0.5 text-[12.5px] font-medium text-slate">
                  {t("stageCount", { count: stageQuestions.length })}
                </span>
              </div>

              {stageQuestions.length === 0 ? (
                <p className="py-2 text-[13.5px] text-slate">
                  {t("emptyStage")}
                </p>
              ) : (
                <ul className="m-0 grid list-none gap-2.5 p-0">
                  {stageQuestions.map((q) => {
                    const isEditing = editingId === q.id && editDraft !== null;
                    return (
                      <li
                        key={q.id}
                        className="rounded-[8px] border border-rule/80 bg-paper/45 px-3.5 py-3"
                      >
                        {isEditing && editDraft ? (
                          <div className="grid gap-2.5">
                            <input
                              type="text"
                              value={editDraft.text}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  text: e.target.value,
                                })
                              }
                              className="w-full rounded-[8px] border border-rule bg-card px-3 py-2 text-[14.5px] text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
                            />
                            <div className="flex flex-wrap items-center gap-2.5">
                              <input
                                type="text"
                                value={editDraft.persona}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    persona: e.target.value,
                                  })
                                }
                                placeholder={t("personaPlaceholder")}
                                className="min-w-[160px] flex-1 rounded-[8px] border border-rule bg-card px-3 py-1.5 text-[13.5px] text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
                              />
                              <select
                                aria-label={t("stageSelectLabel")}
                                value={editDraft.stage}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    stage: e.target.value as QuestionStage,
                                  })
                                }
                                className="rounded-[8px] border border-rule bg-card px-2.5 py-1.5 text-[13.5px] text-ink focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
                              >
                                {QUESTION_STAGES.map((st) => (
                                  <option key={st} value={st}>
                                    {t(`stages.${st}.name`)}
                                  </option>
                                ))}
                              </select>
                              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-ink">
                                <input
                                  type="checkbox"
                                  checked={editDraft.branded}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      branded: e.target.checked,
                                    })
                                  }
                                  className="accent-cite"
                                />
                                <span>{t("brandedToggle")}</span>
                              </label>
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditDraft(null);
                                }}
                                className="rounded-[8px] border border-rule bg-card px-3 py-1 text-[13px] text-slate hover:text-ink"
                              >
                                {t("cancelEdit")}
                              </button>
                              <button
                                type="button"
                                onClick={saveEdit}
                                className="rounded-[8px] border border-cite bg-cite px-3 py-1 text-[13px] font-medium text-white hover:bg-cite-hover"
                              >
                                {t("saveEdit")}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="text-[14.5px] leading-relaxed text-ink">
                                {q.text}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px]">
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 font-medium ${
                                    q.branded
                                      ? "border-ink/35 bg-card text-ink"
                                      : "border-rule bg-card text-slate"
                                  }`}
                                >
                                  {q.branded
                                    ? t("brandedBadge")
                                    : t("nonBrandedBadge")}
                                </span>
                                <span className="text-slate">
                                  {t("personaPrefix")}
                                  {q.persona}
                                </span>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEdit(q)}
                                className="rounded-[6px] border border-rule bg-card px-2.5 py-1 text-[12.5px] text-ink transition-colors hover:border-cite hover:text-cite"
                              >
                                {t("edit")}
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteQuestion(q.id)}
                                className="rounded-[6px] border border-rule bg-card px-2.5 py-1 text-[12.5px] text-slate transition-colors hover:border-absent/50 hover:text-absent"
                              >
                                {t("delete")}
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Add question trigger / inline form */}
              <div className="mt-3 pt-1">
                {addingStage === stage ? (
                  <div className="grid gap-2.5 rounded-[8px] border border-cite/40 bg-paper p-3">
                    <input
                      type="text"
                      value={newText}
                      onChange={(e) => setNewText(e.target.value)}
                      placeholder={t("addQuestionPlaceholder")}
                      className="w-full rounded-[8px] border border-rule bg-card px-3 py-2 text-[14px] text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        value={newPersona}
                        onChange={(e) => setNewPersona(e.target.value)}
                        placeholder={t("personaPlaceholder")}
                        className="min-w-[160px] flex-1 rounded-[8px] border border-rule bg-card px-3 py-1.5 text-[13.5px] text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
                      />
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-ink">
                        <input
                          type="checkbox"
                          checked={newBranded}
                          onChange={(e) => setNewBranded(e.target.checked)}
                          className="accent-cite"
                        />
                        <span>{t("brandedToggle")}</span>
                      </label>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setAddingStage(null)}
                        className="rounded-[8px] border border-rule bg-card px-3 py-1 text-[13px] text-slate hover:text-ink"
                      >
                        {t("cancelEdit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => confirmAdd(stage)}
                        className="rounded-[8px] border border-cite bg-cite px-3 py-1 text-[13px] font-medium text-white hover:bg-cite-hover"
                      >
                        {t("confirmAdd")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openAddForm(stage)}
                    className="rounded-[8px] border border-dashed border-rule bg-paper/60 px-3 py-1.5 text-[13px] font-medium text-cite transition-colors hover:border-cite hover:bg-card"
                  >
                    + {t("addQuestion")}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {totalCount === 0 && (
        <p className="mt-4 text-[14px] font-medium text-absent">
          {t("emptyTotalWarn")}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-5">
        <button
          type="button"
          onClick={onBack}
          disabled={loading}
          className="btn ghost"
        >
          {t("back")}
        </button>
        <button
          type="button"
          onClick={onSubmit}
          disabled={loading || regenerating || totalCount === 0}
          className="btn disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? t("saving") : t("submit")}
        </button>
      </div>
    </section>
  );
}
