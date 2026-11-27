"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type {
  BrandProfile,
  Project,
  QuestionGenerateConfig,
} from "@/types/detect";

interface EditableListSectionProps {
  title: string;
  hint: string;
  items: string[];
  placeholder: string;
  addLabel: string;
  removeLabel: string;
  onChange: (next: string[]) => void;
}

function EditableListSection({
  title,
  hint,
  items,
  placeholder,
  addLabel,
  removeLabel,
  onChange,
}: EditableListSectionProps) {
  const [draftItem, setDraftItem] = useState("");

  const handleAdd = () => {
    const trimmed = draftItem.trim();
    if (!trimmed) return;
    onChange([...items, trimmed]);
    setDraftItem("");
  };

  const handleEdit = (idx: number, val: string) => {
    const next = [...items];
    next[idx] = val;
    onChange(next);
  };

  const handleRemove = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx));
  };

  return (
    <div className="grid gap-2.5 rounded-[10px] border border-rule bg-paper/50 p-4">
      <div>
        <h3 className="font-sans text-[15px] font-semibold text-ink">
          {title}
        </h3>
        <p className="text-[13px] text-slate">{hint}</p>
      </div>

      <div className="grid gap-2">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-start gap-2">
            <textarea
              rows={2}
              value={item}
              onChange={(e) => handleEdit(idx, e.target.value)}
              aria-label={`${title} ${idx + 1}`}
              className="min-w-0 flex-1 resize-none rounded-[8px] border border-rule bg-card px-3 py-2 font-sans text-[14px] leading-snug text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
            />
            <button
              type="button"
              onClick={() => handleRemove(idx)}
              className="shrink-0 rounded-[8px] border border-rule bg-card px-2.5 py-2 text-[13px] text-slate transition-colors hover:border-absent/50 hover:text-absent"
            >
              {removeLabel}
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 pt-1">
        <input
          type="text"
          value={draftItem}
          onChange={(e) => setDraftItem(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-[8px] border border-rule bg-card px-3 py-2 text-[14px] text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="shrink-0 rounded-[8px] border border-cite bg-card px-3 py-2 text-[13px] font-medium text-cite transition-colors hover:bg-cite/8"
        >
          {addLabel}
        </button>
      </div>
    </div>
  );
}

interface ProfileEditorStepProps {
  project: Project;
  profile: BrandProfile;
  genConfig: QuestionGenerateConfig;
  loading: boolean;
  regenerating: boolean;
  onChangeProfile: (next: BrandProfile) => void;
  onChangeGenConfig: (next: QuestionGenerateConfig) => void;
  onRegenerateProfile: () => void;
  onBack: () => void;
  onSubmit: () => void;
}

export function ProfileEditorStep({
  project,
  profile,
  genConfig,
  loading,
  regenerating,
  onChangeProfile,
  onChangeGenConfig,
  onRegenerateProfile,
  onBack,
  onSubmit,
}: ProfileEditorStepProps) {
  const t = useTranslations("detectPage.profileStep");
  const [newFactKey, setNewFactKey] = useState("");
  const [newFactVal, setNewFactVal] = useState("");

  const factEntries = Object.entries(profile.facts);

  const handleFactKeyChange = (oldKey: string, nextKey: string) => {
    const entries = Object.entries(profile.facts).map(([k, v]) =>
      k === oldKey ? [nextKey, v] : [k, v]
    );
    onChangeProfile({
      ...profile,
      facts: Object.fromEntries(entries),
    });
  };

  const handleFactValueChange = (key: string, nextValue: string) => {
    onChangeProfile({
      ...profile,
      facts: {
        ...profile.facts,
        [key]: nextValue,
      },
    });
  };

  const handleRemoveFact = (key: string) => {
    const nextFacts = { ...profile.facts };
    delete nextFacts[key];
    onChangeProfile({
      ...profile,
      facts: nextFacts,
    });
  };

  const handleAddFact = () => {
    const k = newFactKey.trim();
    const v = newFactVal.trim();
    if (!k || !v) return;
    onChangeProfile({
      ...profile,
      facts: {
        ...profile.facts,
        [k]: v,
      },
    });
    setNewFactKey("");
    setNewFactVal("");
  };

  return (
    <section
      aria-labelledby="profile-step-heading"
      className="rounded-[14px] border border-rule bg-card p-5 sm:p-7"
    >
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-5">
        <div className="max-w-[40em]">
          <h2
            id="profile-step-heading"
            className="text-[22px] text-ink sm:text-[25px]"
          >
            {t("heading")}
          </h2>
          <p className="mt-1.5 text-[15px] text-slate">{t("lead")}</p>
        </div>
        <button
          type="button"
          disabled={regenerating || loading}
          onClick={onRegenerateProfile}
          className="btn ghost !px-3.5 !py-2 !text-[13.5px]"
        >
          {regenerating ? t("regenerating") : t("regenerate")}
        </button>
      </div>

      {/* Project Summary Bar */}
      <div className="mb-6 flex flex-wrap gap-x-6 gap-y-2 rounded-[10px] border border-rule bg-paper px-4 py-3 text-[13.5px]">
        <div className="min-w-0">
          <span className="text-slate">{t("projectMetaSite")}：</span>
          <span className="font-medium break-all text-ink">
            {project.site_url}
          </span>
        </div>
        <div>
          <span className="text-slate">{t("projectMetaIndustry")}：</span>
          <span className="font-medium text-ink">{project.industry}</span>
        </div>
        <div>
          <span className="text-slate">{t("projectMetaAliases")}：</span>
          <span className="font-medium text-ink">
            {project.aliases.join(" / ")}
          </span>
        </div>
      </div>

      <div className="grid gap-5">
        {/* Business summary */}
        <label className="grid gap-1.5 text-[15px] font-semibold text-ink">
          <span>{t("businessLabel")}</span>
          <small className="text-[13px] font-normal text-slate">
            {t("businessHint")}
          </small>
          <textarea
            rows={3}
            maxLength={40}
            value={profile.business}
            onChange={(e) =>
              onChangeProfile({ ...profile, business: e.target.value })
            }
            className="w-full rounded-[8px] border border-rule bg-card px-3 py-2.5 font-sans text-[14.5px] font-normal leading-relaxed text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
          />
        </label>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <EditableListSection
            title={t("sellingPointsLabel")}
            hint={t("sellingPointsHint")}
            items={profile.selling_points}
            placeholder={t("sellingPointsPlaceholder")}
            addLabel={t("addItem")}
            removeLabel={t("removeItem")}
            onChange={(selling_points) =>
              onChangeProfile({ ...profile, selling_points })
            }
          />
          <EditableListSection
            title={t("audienceLabel")}
            hint={t("audienceHint")}
            items={profile.audience}
            placeholder={t("audiencePlaceholder")}
            addLabel={t("addItem")}
            removeLabel={t("removeItem")}
            onChange={(audience) => onChangeProfile({ ...profile, audience })}
          />
          <EditableListSection
            title={t("scenariosLabel")}
            hint={t("scenariosHint")}
            items={profile.scenarios}
            placeholder={t("scenariosPlaceholder")}
            addLabel={t("addItem")}
            removeLabel={t("removeItem")}
            onChange={(scenarios) => onChangeProfile({ ...profile, scenarios })}
          />
        </div>

        {/* Official Facts */}
        <div className="grid gap-3 rounded-[10px] border border-rule bg-paper/50 p-4">
          <div>
            <h3 className="font-sans text-[15px] font-semibold text-ink">
              {t("factsLabel")}
            </h3>
            <p className="text-[13px] text-slate">{t("factsHint")}</p>
          </div>

          <div className="grid gap-2">
            {factEntries.map(([factKey, factVal], idx) => (
              <div
                key={`${idx}-${factKey}`}
                className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.4fr_auto]"
              >
                <input
                  type="text"
                  value={factKey}
                  aria-label={`Fact key ${idx + 1}`}
                  onChange={(e) => handleFactKeyChange(factKey, e.target.value)}
                  className="min-w-0 rounded-[8px] border border-rule bg-card px-3 py-2 text-[14px] font-medium text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
                />
                <input
                  type="text"
                  value={factVal}
                  aria-label={`Fact value ${idx + 1}`}
                  onChange={(e) =>
                    handleFactValueChange(factKey, e.target.value)
                  }
                  className="min-w-0 rounded-[8px] border border-rule bg-card px-3 py-2 text-[14px] text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveFact(factKey)}
                  className="rounded-[8px] border border-rule bg-card px-3 py-2 text-[13px] text-slate transition-colors hover:border-absent/50 hover:text-absent"
                >
                  {t("removeItem")}
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-[1fr_1.4fr_auto]">
            <input
              type="text"
              value={newFactKey}
              onChange={(e) => setNewFactKey(e.target.value)}
              placeholder={t("factKeyPlaceholder")}
              className="min-w-0 rounded-[8px] border border-rule bg-card px-3 py-2 text-[14px] text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
            />
            <input
              type="text"
              value={newFactVal}
              onChange={(e) => setNewFactVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddFact();
                }
              }}
              placeholder={t("factValuePlaceholder")}
              className="min-w-0 rounded-[8px] border border-rule bg-card px-3 py-2 text-[14px] text-ink focus:border-transparent focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
            />
            <button
              type="button"
              onClick={handleAddFact}
              className="rounded-[8px] border border-cite bg-card px-3 py-2 text-[13px] font-medium text-cite transition-colors hover:bg-cite/8"
            >
              {t("addFact")}
            </button>
          </div>
        </div>

        {/* Question Generation Config */}
        <div className="grid gap-4 rounded-[10px] border border-rule bg-card p-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <div>
            <h3 className="font-sans text-[15px] font-semibold text-ink">
              {t("genConfigTitle")}
            </h3>
            <p className="text-[13px] text-slate">{t("genConfigHint")}</p>
          </div>

          <label className="grid gap-1 text-[13px] font-medium text-ink">
            <span>{t("perStageLabel")}</span>
            <select
              value={genConfig.per_stage}
              onChange={(e) =>
                onChangeGenConfig({
                  ...genConfig,
                  per_stage: Number(e.target.value),
                })
              }
              className="rounded-[8px] border border-rule bg-card px-3 py-2 text-[14px] font-normal text-ink focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
            >
              {[3, 4, 5, 6].map((count) => (
                <option key={count} value={count}>
                  {t("perStageOption", { count })}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1 text-[13px] font-medium text-ink">
            <span>{t("brandedRatioLabel")}</span>
            <select
              value={genConfig.branded_ratio}
              onChange={(e) =>
                onChangeGenConfig({
                  ...genConfig,
                  branded_ratio: Number(e.target.value),
                })
              }
              className="rounded-[8px] border border-rule bg-card px-3 py-2 text-[14px] font-normal text-ink focus:outline-2 focus:outline-cite focus:outline-offset-[-1px]"
            >
              {[0.1, 0.15, 0.2].map((ratio) => (
                <option key={ratio} value={ratio}>
                  {t("brandedRatioOption", {
                    percent: Math.round(ratio * 100),
                  })}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-5">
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
            disabled={loading || regenerating}
            className="btn"
          >
            {loading ? t("submitting") : t("submit")}
          </button>
        </div>
      </div>
    </section>
  );
}
