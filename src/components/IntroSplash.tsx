import { useEffect, useRef, useState } from 'react';
import { t, type Lang } from '../i18n/translations';

interface Props {
  lang: Lang;
}

const STORAGE_KEY = 'v4f_intro_seen';
const STEP_MS = 3200;

export default function IntroSplash({ lang }: Props) {
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);
  const reducedMotion = useRef(false);

  useEffect(() => {
    reducedMotion.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!localStorage.getItem(STORAGE_KEY)) {
      setVisible(true);
    }
  }, []);

  const steps = [
    { title: t(lang, 'intro.step1Title'), body: t(lang, 'intro.step1Body') },
    { title: t(lang, 'intro.step2Title'), body: t(lang, 'intro.step2Body') },
    { title: t(lang, 'intro.step3Title'), body: t(lang, 'intro.step3Body') },
  ];
  const isLast = step === steps.length - 1;

  useEffect(() => {
    if (!visible || reducedMotion.current) return;
    const timeout = setTimeout(() => {
      if (isLast) dismiss();
      else setStep((s) => s + 1);
    }, STEP_MS);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, step]);

  function dismiss() {
    localStorage.setItem(STORAGE_KEY, 'true');
    setVisible(false);
  }

  if (!visible) return null;

  const current = steps[step];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={current.title}
    >
      <button
        type="button"
        onClick={dismiss}
        className="absolute right-4 top-4 text-xs font-medium text-white/70 transition hover:text-white"
      >
        {t(lang, 'intro.skip')} →
      </button>

      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-8 text-center">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-primary bg-primary/10 text-lg font-semibold text-primary">
          {step + 1}
        </div>
        <h2 className="text-lg font-semibold text-card-foreground">{current.title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{current.body}</p>

        <div className="mt-6 flex justify-center gap-1.5">
          {steps.map((_, i) => (
            <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === step ? 'bg-primary' : 'bg-border'}`} />
          ))}
        </div>

        <div className="mt-5">
          <button
            type="button"
            onClick={() => (isLast ? dismiss() : setStep((s) => s + 1))}
            className="btn-primary !py-1.5 text-xs"
          >
            {isLast ? t(lang, 'intro.done') : t(lang, 'intro.next')}
          </button>
        </div>
      </div>
    </div>
  );
}
