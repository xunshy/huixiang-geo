from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field, StringConstraints, ValidationInfo, field_validator
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError

from app.models import Booking, QuestionSet

from .dependencies import Database, api_error, require_project, require_run

router = APIRouter(tags=["bookings"])

_NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class BookingInput(BaseModel):
    project_id: _NonBlank
    run_id: _NonBlank
    package: Literal["diagnosis", "quarterly", "annual"]
    contact_name: Annotated[str, Field(min_length=1, max_length=60)]
    contact: Annotated[str, Field(min_length=1, max_length=120)]
    gap_titles: list[Annotated[str, Field(max_length=120)]] = Field(
        default_factory=list, max_length=10,
    )
    note: Annotated[str, Field(max_length=1000)] | None = None

    @field_validator("contact_name", "contact")
    @classmethod
    def validate_contact_fields(cls, value: str, info: ValidationInfo) -> str:
        value = value.strip()
        if not value:
            label = "联系人姓名" if info.field_name == "contact_name" else "联系方式"
            raise ValueError(f"{label}不能为空")
        return value


class BookingReceipt(BaseModel):
    id: str
    status: Literal["received"] = "received"
    created_at: datetime


@router.post("/bookings", status_code=201)
def create_booking(body: BookingInput, db: Database) -> BookingReceipt:
    bind = db.get_bind()
    if isinstance(bind, Engine):
        # Use the same pool without exposing booking values in SQL diagnostics.
        private_bind = bind.execution_options()
        private_bind.hide_parameters = True
        db.bind = private_bind

    try:
        require_project(db, body.project_id)
        run = require_run(db, body.run_id)
        question_set = db.get(QuestionSet, run.question_set_id)
        if question_set is None or question_set.project_id != body.project_id:
            raise api_error(422, "run_project_mismatch", "检测不属于该项目")

        booking = Booking(**body.model_dump())
        db.add(booking)
        db.flush()
        receipt = BookingReceipt(id=booking.id, created_at=booking.created_at)
        db.commit()
    except SQLAlchemyError:
        # The session dependency closes and rolls back uncommitted work.
        raise api_error(500, "booking_save_failed", "预约暂时无法保存") from None
    return receipt
