"use client";

import { ReactNode, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";
import { useViewportMatch } from "@/lib/use-viewport-match";

export interface MobileFormFlowStep {
  id: string;
  title: string;
  description?: string;
  content: ReactNode;
  validate?: () => string | null;
}

interface MobileFormFlowProps {
  steps: MobileFormFlowStep[];
  desktopContent: ReactNode;
  submitLabel: string;
  cancelLabel?: string;
  onCancel?: () => void;
  submitting?: boolean;
  formId?: string;
  mobileBreakpoint?: number;
}

function focusFirstInvalidField(container: HTMLElement | null) {
  const invalidField = container?.querySelector<HTMLElement>(
    "input:invalid, select:invalid, textarea:invalid, [aria-invalid='true']"
  );

  invalidField?.focus();
}

export function MobileFormFlow({
  steps,
  desktopContent,
  submitLabel,
  cancelLabel = "Cancelar",
  onCancel,
  submitting = false,
  formId,
  mobileBreakpoint = 640
}: MobileFormFlowProps) {
  const isMobile = useViewportMatch(mobileBreakpoint);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const activeStepRef = useRef<HTMLDivElement | null>(null);

  const currentStep = useMemo(
    () => steps[Math.min(currentStepIndex, Math.max(steps.length - 1, 0))] ?? null,
    [currentStepIndex, steps]
  );

  if (!isMobile || steps.length === 0 || !currentStep) {
    return <>{desktopContent}</>;
  }

  function handlePrevious() {
    setValidationMessage(null);
    setCurrentStepIndex((currentValue) => Math.max(0, currentValue - 1));
  }

  function handleNext() {
    const validationResult = currentStep.validate?.() ?? null;

    if (validationResult) {
      setValidationMessage(validationResult);
      focusFirstInvalidField(activeStepRef.current);
      return;
    }

    setValidationMessage(null);
    setCurrentStepIndex((currentValue) => Math.min(steps.length - 1, currentValue + 1));
  }

  const isLastStep = currentStepIndex === steps.length - 1;

  return (
    <div className="ui-mobile-form-flow">
      <div className="ui-mobile-form-flow-header">
        <div
          className="ui-mobile-form-flow-progress"
          aria-hidden="true"
          style={{ ["--step-count" as string]: String(steps.length) }}
        >
          {steps.map((step, index) => (
            <span
              key={step.id}
              className={index === currentStepIndex ? "active" : index < currentStepIndex ? "done" : ""}
            />
          ))}
        </div>
        <div className="ui-mobile-form-flow-titles">
          <span className="ui-mobile-form-flow-step-label">
            Etapa {currentStepIndex + 1} de {steps.length}
          </span>
          <strong>{currentStep.title}</strong>
          {currentStep.description ? <p>{currentStep.description}</p> : null}
        </div>
      </div>

      <div className="ui-mobile-form-flow-body" ref={activeStepRef}>
        {currentStep.content}
      </div>

      {validationMessage ? <p className="ui-mobile-form-flow-error">{validationMessage}</p> : null}

      <div className="ui-mobile-form-flow-footer">
        <Button type="button" variant="ghost" onClick={currentStepIndex === 0 ? onCancel : handlePrevious}>
          {currentStepIndex === 0 ? cancelLabel : <><ChevronLeft size={15} /> Voltar</>}
        </Button>
        {isLastStep ? (
          <Button type={formId ? "submit" : "button"} form={formId} disabled={submitting}>
            {submitLabel}
          </Button>
        ) : (
          <Button type="button" onClick={handleNext}>
            Continuar <ChevronRight size={15} />
          </Button>
        )}
      </div>
    </div>
  );
}
