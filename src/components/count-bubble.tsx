/** Bulle de chiffre à côté d'un libellé (onglets) ; `dot` : bille rouge posée dessus, comme une notification */
export function CountBubble({ n, dot }: { n: number; dot?: string }) {
  return (
    <span className="relative grid h-[18px] min-w-[18px] place-items-center rounded-full bg-foreground/15 px-1.5 text-[0.7rem] leading-none font-semibold text-foreground tabular-nums">
      {n}
      {dot && <span role="img" aria-label={dot} className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-destructive ring-[1.5px] ring-background" />}
    </span>
  )
}
