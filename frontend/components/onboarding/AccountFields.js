import { OnboardingField as Field } from "./OnboardingFlow";
import styles from "./Onboarding.module.css";

function nationalNumber(value) {
  return (value || "").trim().replace(/^\+91\s*/, "").replace(/\D/g, "");
}

export function mobileDigits(value) {
  return nationalNumber(value).slice(0, 10);
}

function MobileInput({ className, id, onMobileChange, ...props }) {
  const prefixId = id + "-country-code";

  function handlePaste(event) {
    const pasted = event.clipboardData.getData("text");
    // Strip the prefix before maxLength truncates a formatted number.
    const digits = nationalNumber(pasted);
    if (digits.length === 10 && pasted !== digits) {
      event.preventDefault();
      onMobileChange(digits);
    }
  }

  return (
    <div className={`${className} ${styles.phoneControl}`}>
      <span id={prefixId}>+91</span>
      <input {...props} id={id} aria-describedby={prefixId}
        onChange={(event) => onMobileChange(mobileDigits(event.target.value))} onPaste={handlePaste} />
    </div>
  );
}

export default function AccountFields({ nameField, email, mobile, onMobileChange, children }) {
  return (
    <div className={`${styles.fields} ${styles.columns}`}>
      <Field label="Full name" autoComplete="name" required {...nameField} />
      <Field label="Account email" type="email" value={email} readOnly />
      <Field label="Mobile number" as={MobileInput} type="tel" inputMode="numeric"
        autoComplete="tel-national" pattern="[0-9]{10}" maxLength={10} required name="contactNumber"
        value={mobile} onMobileChange={onMobileChange} />
      {children}
    </div>
  );
}
