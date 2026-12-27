import React, { useState, useEffect } from 'react';

interface CurrencyInputProps {
  value: number;
  onValueChange: (val: number) => void;
  className?: string;
  required?: boolean;
  placeholder?: string;
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
}

export default function CurrencyInput({ value, onValueChange, className, ...props }: CurrencyInputProps) {
  const [displayValue, setDisplayValue] = useState("");

  // Sync external value to display value if not currently editing
  useEffect(() => {
    if (value === 0 && !displayValue) return;
    
    // Format to en-IN with up to 2 decimal places
    const formatted = value ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : "";
    
    // Only update if the numeric value doesn't match the current display string's numeric value
    // This prevents wiping out trailing dots (e.g. "100.")
    const currentParsed = parseFloat(displayValue.replace(/,/g, '')) || 0;
    if (currentParsed !== value) {
      setDisplayValue(formatted);
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value;
    
    // Allow numbers, commas, and a single decimal point
    if (/^[\d,]*\.?\d{0,2}$/.test(val) || val === "") {
      setDisplayValue(val);
      const parsed = parseFloat(val.replace(/,/g, '')) || 0;
      onValueChange(parsed);
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const parsed = parseFloat(displayValue.replace(/,/g, '')) || 0;
    setDisplayValue(parsed ? parsed.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : "");
    if (props.onBlur) props.onBlur(e);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={displayValue}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
      {...props}
    />
  );
}
