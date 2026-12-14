import { ShuttleIcon } from './shuttle-icon';
import styles from './payment-wait.module.css';

export function PaymentWait() {
  return <div className={styles.track} data-payment-wait="" aria-hidden="true">
    <div className={styles.lane}>
      <div className={styles.shuttle}><ShuttleIcon /></div>
    </div>
  </div>;
}
