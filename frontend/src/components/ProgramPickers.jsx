import React, { useEffect, useRef, useState } from "react";
export function UniversityPicker({ universities, value, loading, onChange }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const pickerRef = useRef(null);
  const selected = universities.find((university) => university.id === value);

  useEffect(() => {
    if (!open) return undefined;
    function closeOnOutsideClick(event) {
      if (!pickerRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  function choose(university) {
    onChange(university.id);
    setOpen(false);
    pickerRef.current?.querySelector(".university-trigger")?.focus();
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      setOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setActiveIndex(Math.max(0, universities.findIndex((university) => university.id === value)));
        setOpen(true);
      } else {
        const direction = event.key === "ArrowDown" ? 1 : -1;
        setActiveIndex((current) => (current + direction + universities.length) % universities.length);
      }
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open && universities[activeIndex]) choose(universities[activeIndex]);
      else setOpen(true);
    }
  }

  return (
    <div className="university-picker" ref={pickerRef}>
      <button
        id="university"
        className={`university-trigger${open ? " is-open" : ""}`}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls="university-options"
        aria-activedescendant={open && universities[activeIndex] ? `university-option-${universities[activeIndex].id}` : undefined}
        disabled={loading || !universities.length}
        onClick={() => {
          setActiveIndex(Math.max(0, universities.findIndex((university) => university.id === value)));
          setOpen((current) => !current);
        }}
        onKeyDown={handleKeyDown}
      >
        <span className="university-trigger-label">{loading ? "Loading universities..." : selected?.name || "Choose a university"}</span>
        <svg className="university-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </button>
      {open && <div className="university-menu" id="university-options" role="listbox" aria-labelledby="university-label">
        {universities.map((university, index) => (
          <button
            className={`university-option${value === university.id ? " is-selected" : ""}${activeIndex === index ? " is-active" : ""}`}
            id={`university-option-${university.id}`}
            key={university.id}
            type="button"
            role="option"
            aria-selected={value === university.id}
            style={{ "--option-index": index }}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => choose(university)}
          >
            <span className="university-option-mark" aria-hidden="true" />
            <span>{university.name}</span>
            {value === university.id && <span className="university-option-check" aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>}
    </div>
  );
}

export function MobileProgramPicker({ programs, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const pickerRef = useRef(null);
  const selectedIndex = programs.findIndex((program) => program.program_id === value);
  const selected = programs[selectedIndex];

  useEffect(() => {
    if (!open) return undefined;
    function closeOnOutsideClick(event) {
      if (!pickerRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  function choose(program) {
    onChange(program.program_id);
    setOpen(false);
    pickerRef.current?.querySelector(".university-trigger")?.focus();
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      setOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setActiveIndex(Math.max(0, selectedIndex));
        setOpen(true);
      } else {
        const direction = event.key === "ArrowDown" ? 1 : -1;
        setActiveIndex((current) => (current + direction + programs.length) % programs.length);
      }
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open && programs[activeIndex]) choose(programs[activeIndex]);
      else setOpen(true);
    }
  }

  return (
    <div className="mobile-program-picker university-picker" ref={pickerRef}>
      <button
        id="mobile-program"
        className={`university-trigger${open ? " is-open" : ""}`}
        type="button"
        role="combobox"
        aria-label="Choose a course"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls="mobile-program-options"
        aria-activedescendant={open && programs[activeIndex] ? `mobile-program-option-${programs[activeIndex].id}` : undefined}
        onClick={() => {
          setActiveIndex(Math.max(0, selectedIndex));
          setOpen((current) => !current);
        }}
        onKeyDown={handleKeyDown}
      >
        <span className="university-trigger-label">{selected?.program || "Choose a course"}</span>
        <svg className="university-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </button>
      {open && <div className="university-menu" id="mobile-program-options" role="listbox" aria-label="Courses">
        {programs.map((program, index) => (
          <button
            className={`university-option${value === program.program_id ? " is-selected" : ""}${activeIndex === index ? " is-active" : ""}`}
            id={`mobile-program-option-${program.program_id}`}
            key={program.program_id}
            type="button"
            role="option"
            aria-selected={value === program.program_id}
            style={{ "--option-index": index }}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => choose(program)}
          >
            <span className="university-option-mark" aria-hidden="true" />
            <span>{program.program}</span>
            {value === program.program_id && <span className="university-option-check" aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>}
    </div>
  );
}
