import { useEffect, type RefObject } from "react";

/**
 * После неудачной отправки формы переводит фокус на первое поле с ошибкой (aria-invalid), как формы кабинета:
 * скринридер прочитает поле вместе с текстом ошибки, а клавиатура окажется там, где нужно исправить.
 * `state` — состояние useActionState: новый объект на каждую отправку, поэтому эффект срабатывает и при повторной ошибке.
 */
export function useFocusFirstInvalid(
  formRef: RefObject<HTMLFormElement | null>,
  state: { ok?: boolean; fieldErrors?: Record<string, string | undefined> },
) {
  useEffect(() => {
    if (state.ok !== false || !state.fieldErrors || Object.keys(state.fieldErrors).length === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [formRef, state]);
}
