interface TextFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onEnter?: () => void;
  type?: string;
  min?: number;
  max?: number;
  className?: string;
}

export default function TextField({
  value,
  onChange,
  placeholder,
  onEnter,
  type = "text",
  min,
  max,
  className = "",
}: TextFieldProps) {
  return (
    <input
      type={type}
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
      placeholder={placeholder}
      className={`bg-surface-container-lowest border border-outline-variant/60 rounded-xl px-md py-2 text-on-surface text-body-md placeholder-on-surface-variant/60 focus:outline-none focus:border-primary transition-all ${className}`}
    />
  );
}