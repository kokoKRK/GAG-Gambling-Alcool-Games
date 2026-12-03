import styles from './TurnBanner.module.css'

interface Props {
  name?: string
  hint?: string
}

export function TurnBanner({ name, hint = 'Passe le téléphone' }: Props) {
  if (!name) return null
  return (
    <div className={styles.banner} role="status">
      <strong>Tour de {name}</strong>
      <span>{hint}</span>
    </div>
  )
}
