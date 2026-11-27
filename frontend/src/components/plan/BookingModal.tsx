"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ApiRequestError } from "@/lib/api";
import { planDataSource } from "@/mocks/plan";
import type {
  BookingInquiryResult,
  BookingTierId,
  PlanResponse,
} from "@/types/plan";

interface ServiceTierOption {
  id: BookingTierId;
  name: string;
}

interface BookingModalProps {
  open: boolean;
  initialTier: BookingTierId;
  plan: PlanResponse;
  onClose: () => void;
}

export function BookingModal({
  open,
  initialTier,
  plan,
  onClose,
}: BookingModalProps) {
  const t = useTranslations("planPage");
  const tiers = (t.raw("service.tiers") as ServiceTierOption[]).filter(
    (item) => item.id !== "diagnostic"
  );

  const [tier, setTier] = useState<BookingTierId>(
    initialTier === "diagnostic" ? "quarterly" : initialTier
  );
  const [contactName, setContactName] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedGaps, setSelectedGaps] = useState<string[]>(() =>
    plan.gaps.filter((g) => g.priority === 1).map((g) => g.title)
  );
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<BookingInquiryResult | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const toggleGap = (title: string) => {
    setSelectedGaps((prev) =>
      prev.includes(title) ? prev.filter((item) => item !== title) : [...prev, title]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactInfo.trim()) {
      setErrorMsg(t("modal.validationError"));
      return;
    }
    setErrorMsg("");
    setSubmitting(true);
    try {
      const res = await planDataSource.submitBooking({
        project_id: plan.project_id,
        run_id: plan.run_id,
        tier,
        brand_name: plan.brand_name,
        site_url: plan.site_url,
        contact_name: contactName.trim(),
        contact_info: contactInfo.trim(),
        focus_gap_titles: selectedGaps,
        notes: notes.trim(),
      });
      setResult(res);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof ApiRequestError
          ? err.message
          : err instanceof Error
            ? err.message
            : t("modal.submitErrorFallback")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setResult(null);
    setErrorMsg("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        className="max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-[14px] border border-rule bg-card p-6 shadow-[0_24px_48px_-20px_rgba(22,33,58,0.35)]"
      >
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-rule pb-3">
          <div>
            <h2
              id="booking-modal-title"
              className="text-[20px] font-bold text-ink"
            >
              {t("modal.title", { brand: plan.brand_name })}
            </h2>
            <p className="mt-1 text-[13.5px] leading-[1.6] text-slate">
              {t("modal.subtitle")}
            </p>
          </div>
          <button
            type="button"
            aria-label={t("modal.closeLabel")}
            onClick={handleClose}
            className="cursor-pointer rounded-[8px] border border-rule bg-verdict px-2.5 py-1 text-[13px] text-slate hover:text-ink"
          >
            ✕
          </button>
        </div>

        {result ? (
          <div className="grid gap-4 py-2">
            {result.received ? (
              <div className="rounded-[12px] border border-cite/40 bg-cite/5 p-4">
                <div className="font-serif text-[17px] font-bold text-cite">
                  {t("modal.successTitle", { brand: result.brand_name })}
                </div>
                <p className="mt-1.5 text-[14px] leading-[1.65] text-ink">
                  {t("modal.successBody", {
                    inquiryId: result.inquiry_id,
                    gapCount: selectedGaps.length,
                    contactInfo: contactInfo.trim(),
                  })}
                </p>
              </div>
            ) : (
              <div className="rounded-[12px] border border-absent/45 bg-[#FFF8F4] p-4">
                <div className="font-serif text-[17px] font-bold text-absent">
                  {t("modal.mockNoticeTitle")}
                </div>
                <p className="mt-1.5 text-[14px] leading-[1.65] text-ink">
                  {t("modal.mockNoticeBody", {
                    brand: result.brand_name,
                    gapCount: selectedGaps.length,
                  })}
                </p>
              </div>
            )}
            <div className="flex justify-end">
              <button type="button" onClick={handleClose} className="btn">
                {t("modal.doneBtn")}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-[8px] border border-rule bg-verdict px-3 py-2 text-[13px]">
                <span className="block text-[11.5px] text-slate">
                  {t("modal.brandLabel")}
                </span>
                <span className="font-medium text-ink">{plan.brand_name}</span>
              </div>
              <div className="rounded-[8px] border border-rule bg-verdict px-3 py-2 text-[13px]">
                <span className="block text-[11.5px] text-slate">
                  {t("modal.siteLabel")}
                </span>
                <span className="truncate font-medium text-ink block">
                  {plan.site_url}
                </span>
              </div>
            </div>

            <label
              htmlFor="booking-tier"
              className="grid gap-1.5 text-[13.5px] font-medium text-ink"
            >
              <span>{t("modal.tierLabel")}</span>
              <select
                id="booking-tier"
                name="tier"
                value={tier}
                onChange={(e) => setTier(e.target.value as BookingTierId)}
                className="w-full rounded-[8px] border border-rule bg-card px-3 py-2.5 text-[14px] text-ink"
              >
                {tiers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label
                htmlFor="booking-contact-name"
                className="grid gap-1.5 text-[13.5px] font-medium text-ink"
              >
                <span>{t("modal.contactNameLabel")}</span>
                <input
                  id="booking-contact-name"
                  name="contactName"
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder={t("modal.contactNamePlaceholder")}
                  className="w-full rounded-[8px] border border-rule bg-card px-3 py-2 text-[14px] text-ink"
                />
              </label>
              <label
                htmlFor="booking-contact-info"
                className="grid gap-1.5 text-[13.5px] font-medium text-ink"
              >
                <span>{t("modal.contactInfoLabel")}</span>
                <input
                  id="booking-contact-info"
                  name="contactInfo"
                  type="text"
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder={t("modal.contactInfoPlaceholder")}
                  className="w-full rounded-[8px] border border-rule bg-card px-3 py-2 text-[14px] text-ink"
                />
              </label>
            </div>

            <fieldset className="rounded-[8px] border border-rule p-3">
              <legend className="px-1.5 text-[13px] font-medium text-ink">
                {t("modal.gapsLabel")}
              </legend>
              <div className="grid gap-2">
                {plan.gaps.map((gap, idx) => (
                  <label
                    key={gap.title}
                    htmlFor={`booking-gap-${idx}`}
                    className="flex cursor-pointer items-start gap-2 text-[13px] font-normal text-ink"
                  >
                    <input
                      id={`booking-gap-${idx}`}
                      name={`gap_${idx}`}
                      type="checkbox"
                      checked={selectedGaps.includes(gap.title)}
                      onChange={() => toggleGap(gap.title)}
                      className="mt-1 accent-cite"
                    />
                    <span>{gap.title}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label
              htmlFor="booking-notes"
              className="grid gap-1.5 text-[13.5px] font-medium text-ink"
            >
              <span>{t("modal.notesLabel")}</span>
              <textarea
                id="booking-notes"
                name="notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("modal.notesPlaceholder")}
                className="w-full rounded-[8px] border border-rule bg-card px-3 py-2 text-[14px] text-ink"
              />
            </label>

            {errorMsg && (
              <p className="text-[13px] font-medium text-absent">{errorMsg}</p>
            )}

            <div className="mt-1 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={handleClose}
                className="btn ghost"
              >
                {t("modal.cancelBtn")}
              </button>
              <button type="submit" disabled={submitting} className="btn">
                {submitting ? t("modal.submittingBtn") : t("modal.submitBtn")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
