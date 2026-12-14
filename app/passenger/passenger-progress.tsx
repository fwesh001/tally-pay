const steps = [
  { label: 'Choose your ride', shortLabel: 'Ride' },
  { label: 'Confirm payment', shortLabel: 'Payment' },
  { label: 'Show your ticket', shortLabel: 'Ticket' },
];

export function PassengerProgress({ current }: { current: 1 | 2 | 3 }) {
  return <ol className="progress-list" aria-label="Passenger steps" role="list">
    {steps.map(({ label, shortLabel }, index) => {
      const step = index + 1;
      return <li key={label} aria-current={current === step ? 'step' : undefined}
        data-step-state={step < current ? 'complete' : current === step ? 'current' : 'upcoming'}>
        <b aria-hidden="true">0{step}</b>{' '}
        <span className="step-label-full">{label}</span>
        <span className="step-label-short" aria-hidden="true">{shortLabel}</span>
        {step < current && <span className="step-complete-label"> (completed)</span>}
      </li>;
    })}
  </ol>;
}
