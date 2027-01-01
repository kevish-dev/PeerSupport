"use client";

import { Plus } from "lucide-react";
import { OnboardingField as Field, OnboardingGroup as Group } from "../onboarding/OnboardingFlow";
import styles from "../onboarding/Onboarding.module.css";

export const CAT_PERCENTILES = [
  ["overall", "Overall percentile"],
  ["VARC", "VARC percentile"],
  ["LRDI", "LRDI percentile"],
  ["Quants", "Quant percentile"],
];

const percentileInput = { type: "number", min: 0, max: 100, step: "any" };
const blankExam = { testName: "", score: "", percentile: "" };
const hasValue = (value) => value != null && String(value).trim() !== "";
const rangesValid = (value, max = Infinity) => !hasValue(value) ||
  (Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= max);
const hasExamDetails = ({ testName, score, percentile }) =>
  Boolean(testName.trim()) || hasValue(score) || hasValue(percentile);

export function getMenteeExamFields(profile) {
  const exams = profile?.otherMbaTests ?? (profile?.otherMbaTest ? [profile.otherMbaTest] : []);
  return {
    catHistory: Object.fromEntries(CAT_PERCENTILES.map(([key]) => [key, profile?.catHistory?.[key] ?? ""])),
    otherMbaTests: (exams.length ? exams : [blankExam]).map((exam, key) => ({
      key,
      testName: exam.testName ?? "",
      score: exam.score ?? "",
      percentile: exam.percentile ?? "",
    })),
  };
}

export function getMenteeExamError({ catHistory, otherMbaTests }) {
  if (Object.values(catHistory).some((value) => !rangesValid(value, 100))) {
    return "Enter CAT percentiles between 0 and 100.";
  }

  for (const [index, exam] of otherMbaTests.entries()) {
    if (!hasExamDetails(exam)) continue;
    const { testName, score, percentile } = exam;
    if (!testName.trim() || (!hasValue(score) && !hasValue(percentile))) {
      return `Enter a name and a score or percentile for exam ${index + 1}, or leave the row blank.`;
    }
    if (!rangesValid(score) || !rangesValid(percentile, 100)) {
      return `Check exam ${index + 1}. Scores must be 0 or more and percentiles must be between 0 and 100.`;
    }
  }

  return "";
}

export function appendMenteeExamFields(body, { catHistory, otherMbaTests }) {
  const percentiles = Object.fromEntries(
    Object.entries(catHistory).filter(([, value]) => hasValue(value)).map(([key, value]) => [key, Number(value)])
  );
  const exams = otherMbaTests.filter(hasExamDetails).map(({ testName, score, percentile }) => ({
    testName: testName.trim(),
    ...(hasValue(score) ? { score: Number(score) } : {}),
    ...(hasValue(percentile) ? { percentile: Number(percentile) } : {}),
  }));

  body.append("catHistory", JSON.stringify(percentiles));
  body.append("otherMbaTests", JSON.stringify(exams));
}

function PercentileInput({ className, ...props }) {
  return (
    <div className={`${className} ${styles.percentileControl}`}>
      <input {...props} inputMode="decimal" />
      <span aria-hidden="true">%ile</span>
    </div>
  );
}

export default function MenteeExamFields({ form, onChange, showPercentileUnit = false, removeIcon }) {
  const { catHistory, otherMbaTests } = form;
  const percentileControl = showPercentileUnit ? PercentileInput : "input";

  function changeExams(update) {
    onChange((current) => ({ ...current, otherMbaTests: update(current.otherMbaTests) }));
  }

  function addExam() {
    changeExams((exams) => [...exams, { ...blankExam, key: (exams.at(-1)?.key ?? -1) + 1 }]);
  }

  return (
    <>
      <Group title="CAT percentiles" detail="Enter your overall or section percentiles, from 0 to 100.">
        <div className={`${styles.fields} ${styles.columns}`}>
          {CAT_PERCENTILES.map(([key, label]) => (
            <Field key={key} label={label} as={percentileControl} {...percentileInput} value={catHistory[key]}
              onChange={(event) => {
                const value = event.target.value;
                onChange((current) => ({ ...current, catHistory: { ...current.catHistory, [key]: value } }));
              }} />
          ))}
        </div>
      </Group>

      <Group title="Other MBA exams" detail="Add a score, overall percentile, or both for each exam you’ve taken." action={(
        <button type="button" className={styles.secondary} onClick={addExam} aria-label="Add another MBA exam">
          <Plus size={16} aria-hidden="true" /> Add more
        </button>
      )}>
        {otherMbaTests.map((exam, index) => {
          const examField = (name) => ({
            value: exam[name],
            onChange: (event) => {
              const value = event.target.value;
              changeExams((exams) => exams.map((row) => row.key === exam.key ? { ...row, [name]: value } : row));
            },
          });

          return (
            <fieldset className={styles.entryFields} key={exam.key}>
              <legend>Exam {index + 1}</legend>
              {otherMbaTests.length > 1 && (
                <button type="button" className={styles.textButton} aria-label={`Remove exam ${index + 1}`}
                  title={removeIcon ? "Remove exam" : undefined}
                  onClick={() => changeExams((exams) => exams.filter((row) => row.key !== exam.key))}>
                  {removeIcon ?? "Remove"}
                </button>
              )}
              <div className={`${styles.fields} ${styles.columns}`}>
                <Field label="Exam name" placeholder="E.g. GMAT or XAT" {...examField("testName")} />
                <Field label="Score" type="number" min={0} step="any" {...examField("score")} />
                <Field label="Overall percentile" as={percentileControl} {...percentileInput} {...examField("percentile")} />
              </div>
            </fieldset>
          );
        })}
      </Group>
    </>
  );
}
