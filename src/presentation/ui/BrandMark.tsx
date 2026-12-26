import { cn } from '@/lib/cn'

/** The cube with an R on its right face. Its dark side needs a light ground, so it brings its own tile. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-xl bg-white', className)}>
      <svg viewBox="169 176 908 908" className="size-3/4" aria-hidden>
        <path fill="#ef0018" d="M627 176 1001 400 623 605 245 403z" />
        <path fill="#7a0012" d="M245 403 623 605V1084L500 1018V707L349 630V950L245 892z" />
        <path fill="#b90016" fillRule="evenodd" d="M623 605 1001 400V771L899 826 1001 900 890 959 739 875V1018L623 1084zM734 653V795L914 700V557z" />
      </svg>
    </span>
  )
}

/** The name in the brand's own letters. "room" follows the text colour, so it reads on light and dark. */
export function Wordmark({ className = 'h-5' }: { className?: string }) {
  return (
    <svg viewBox="126 201 1750 267" role="img" aria-label="Redroom" fillRule="evenodd" className={className}>
      <path fill="#c8040e" d="M126 201H358L393 237V350L357 387H342L405 468H306L246 389H201V468H126zM201 267V323H317V267zM443 265H607L640 299V389H482V411H640V468H438L408 436V299zM482 325V347H566V325zM812 201H887V468H683L653 436V299L688 265H812zM727 328V410H812V328z" />
      <path fill="currentColor" d="M936 265H1055V327H975V468H901V299zM1103 265H1271L1303 298V436L1269 468H1099L1068 436V299zM1142 328V410H1228V328zM1350 265H1518L1550 298V436L1516 468H1345L1315 436V299zM1389 328V410H1475V328zM1564 265H1848L1876 293V468H1801V327H1757V468H1682V327H1636V468H1564z" />
    </svg>
  )
}
