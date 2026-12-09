import { useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { IconButton } from './Button'
import { cx } from './classes'
import { CloseIcon, iconSize } from './icons'
import { useModalLayer } from './useModalLayer'

/* One dialog for the whole site: backdrop, card, close control, keyboard
   and focus behaviour. Mount it only while open (`{open && <Modal …>}`);
   the page-specific look comes from `className` on the card, e.g.
   "story-modal". Name the dialog with `labelledBy` (id of its heading) or
   `label` (plain text) — one of them is required for assistive tech. */

type ModalProps = {
  onClose: () => void
  /* Accessible name of the close control, e.g. t('story.closeAria'). */
  closeLabel: string
  labelledBy?: string
  label?: string
  /* Ids of what the dialog opens to say, read out after its name. */
  describedBy?: string
  className?: string
  /* A card opened on top of another modal. */
  stacked?: boolean
  /* Semantic element of the card: one that may carry the dialog role
     (an article may not, nor a figure that holds a figcaption). */
  as?: 'section' | 'div'
  /* What takes the focus on open; the close control by default, a field
     for a dialog that exists to be typed into. */
  initialFocus?: RefObject<HTMLElement | null>
  children: ReactNode
}

export function Modal({ onClose, closeLabel, labelledBy, label, describedBy, className, stacked, as: Card = 'section', initialFocus, children }: ModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  /* A press on the backdrop closes the dialog only once it is let go there:
     moving off before the release calls it off, and a press that began in
     the card (a text selection dragged out) never closes it. */
  const pressedBackdrop = useRef(false)
  useModalLayer(onClose, initialFocus ?? closeRef, layerRef)

  return createPortal(
    <div
      ref={layerRef}
      className={cx('modal-backdrop', stacked && 'is-stacked')}
      role="presentation"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onMouseUp={(event) => {
        if (event.target !== event.currentTarget) pressedBackdrop.current = false
      }}
      onClick={(event) => {
        const closes = pressedBackdrop.current && event.target === event.currentTarget
        pressedBackdrop.current = false
        if (closes) onClose()
      }}
    >
      <Card className={cx('modal-card', className)} role="dialog" aria-modal="true" aria-labelledby={labelledBy} aria-label={label} aria-describedby={describedBy}>
        <IconButton ref={closeRef} className="modal-close" label={closeLabel} onClick={onClose}>
          <CloseIcon size={iconSize.lg} />
        </IconButton>
        {children}
      </Card>
    </div>,
    document.body,
  )
}
