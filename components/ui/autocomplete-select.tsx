"use client";

import { CircleHelp, Loader2 } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Tooltip } from "./tooltip";

export interface AutocompleteOption {
  value: string;
  label: string;
  description?: string;
}

interface AutocompleteSelectProps {
  id: string;
  label?: string;
  helpText?: string;
  value: string;
  onChange: (value: string) => void;
  selectedLabel?: string;
  onSelectedLabelChange?: (label: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  options?: AutocompleteOption[];
  onSearch?: (query: string) => Promise<AutocompleteOption[]>;
  debounceMs?: number;
  noResultsText?: string;
  minSearchLength?: number;
}

function normalizedText(value: string) {
  return value.trim().toLowerCase();
}

const MAX_CACHE_SIZE = 60;

export function AutocompleteSelect({
  id,
  label,
  helpText,
  value,
  onChange,
  selectedLabel,
  onSelectedLabelChange,
  placeholder = "Digite para buscar",
  required = false,
  disabled = false,
  className,
  options = [],
  onSearch,
  debounceMs = 200,
  noResultsText = "Nenhum resultado encontrado",
  minSearchLength = 1
}: AutocompleteSelectProps) {
  const [inputValue, setInputValue] = useState(selectedLabel ?? "");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [asyncOptions, setAsyncOptions] = useState<AutocompleteOption[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [lastSelection, setLastSelection] = useState(selectedLabel ?? "");
  const cacheRef = useRef<Map<string, AutocompleteOption[]>>(new Map());
  const pendingRef = useRef<Map<string, Promise<AutocompleteOption[]>>>(new Map());
  const requestIdRef = useRef(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (selectedLabel && selectedLabel !== lastSelection) {
      setInputValue(selectedLabel);
      setLastSelection(selectedLabel);
    }
  }, [lastSelection, selectedLabel]);

  useEffect(() => {
    if (!value && lastSelection && inputValue === lastSelection) {
      setInputValue("");
      setLastSelection("");
    }
  }, [inputValue, lastSelection, value]);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    }

    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!onSearch || !open || disabled) return;
    const term = normalizedText(inputValue);
    if (term.length < minSearchLength) {
      setLoading(false);
      setAsyncOptions([]);
      return;
    }

    const timer = window.setTimeout(() => {
      const fromCache = cacheRef.current.get(term);
      if (fromCache) {
        setAsyncOptions(fromCache);
        return;
      }

      setLoading(true);
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;

      const pendingRequest = pendingRef.current.get(term) ?? onSearch(term);
      pendingRef.current.set(term, pendingRequest);

      void pendingRequest
        .then((result) => {
          if (requestId !== requestIdRef.current) return;
          cacheRef.current.set(term, result);
          if (cacheRef.current.size > MAX_CACHE_SIZE) {
            const oldestKey = cacheRef.current.keys().next().value;
            if (oldestKey) {
              cacheRef.current.delete(oldestKey);
            }
          }
          setAsyncOptions(result);
        })
        .catch(() => {
          if (requestId !== requestIdRef.current) return;
          setAsyncOptions([]);
        })
        .finally(() => {
          pendingRef.current.delete(term);
          if (requestId !== requestIdRef.current) return;
          setLoading(false);
        });
    }, debounceMs);

    return () => window.clearTimeout(timer);
  }, [debounceMs, disabled, inputValue, minSearchLength, onSearch, open]);

  const visibleOptions = useMemo(() => {
    if (onSearch) return asyncOptions;

    const term = normalizedText(inputValue);
    if (!term) return options.slice(0, 20);
    return options
      .filter((item) => {
        const haystack = `${item.label} ${item.description ?? ""}`.toLowerCase();
        return haystack.includes(term);
      })
      .slice(0, 20);
  }, [asyncOptions, inputValue, onSearch, options]);

  function handleInputChange(nextValue: string) {
    setInputValue(nextValue);
    setOpen(true);
    setActiveIndex(-1);
    setLoading(false);

    if (value) {
      onChange("");
      onSelectedLabelChange?.("");
      setLastSelection("");
    }
  }

  function handleOptionPick(option: AutocompleteOption) {
    setInputValue(option.label);
    setOpen(false);
    setActiveIndex(-1);
    setLoading(false);
    setLastSelection(option.label);
    onChange(option.value);
    onSelectedLabelChange?.(option.label);
  }

  const activeOptionId =
    open && activeIndex >= 0 && activeIndex < visibleOptions.length
      ? `${id}-option-${activeIndex}`
      : undefined;

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!open) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) =>
        current + 1 >= visibleOptions.length ? 0 : current + 1
      );
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) =>
        current - 1 < 0 ? visibleOptions.length - 1 : current - 1
      );
      return;
    }
    if (event.key === "Enter") {
      if (activeIndex < 0 || activeIndex >= visibleOptions.length) return;
      event.preventDefault();
      handleOptionPick(visibleOptions[activeIndex]);
      return;
    }
    if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  return (
    <div ref={containerRef} className={cn("ui-autocomplete-wrap", className)}>
      <label htmlFor={id} className="ui-input-wrap">
        {label ? (
          <span className="ui-label-row">
            <span className="ui-label">{label}</span>
            {helpText ? (
              <Tooltip content={helpText}>
                <button
                  type="button"
                  className="ui-label-help-button"
                  aria-label={`Ajuda: ${label}`}
                >
                  <CircleHelp size={12} />
                </button>
              </Tooltip>
            ) : null}
          </span>
        ) : null}

        <input
          id={id}
          className={cn("ui-input", disabled && "ui-autocomplete-disabled")}
          value={inputValue}
          onChange={(event) => handleInputChange(event.target.value)}
          onFocus={() => {
            if (!disabled) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          disabled={disabled}
          required={required}
          role="combobox"
          aria-haspopup="listbox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={`${id}-menu`}
          aria-activedescendant={activeOptionId}
        />
      </label>

      {open ? (
        <div id={`${id}-menu`} className="ui-autocomplete-menu" role="listbox">
          {loading ? (
            <div className="ui-autocomplete-empty">
              <Loader2 size={14} className="ui-autocomplete-spin" /> Buscando...
            </div>
          ) : visibleOptions.length === 0 ? (
            <div className="ui-autocomplete-empty">{noResultsText}</div>
          ) : (
            visibleOptions.map((option, index) => (
              <button
                key={option.value}
                id={`${id}-option-${index}`}
                type="button"
                role="option"
                aria-selected={value === option.value}
                className={cn(
                  "ui-autocomplete-option",
                  index === activeIndex && "active",
                  value === option.value && "selected"
                )}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => handleOptionPick(option)}
              >
                <span>{option.label}</span>
                {option.description ? (
                  <small className="ui-autocomplete-meta">{option.description}</small>
                ) : null}
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
