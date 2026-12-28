# Sal UI

## SalModal

Use `v-model:open` to control visibility and `title` to label the dialog.
`size="md"` is the default with a 440px maximum; `size="lg"` increases the
maximum to 608px. `manage-focus` opts into moving focus into the dialog,
trapping Tab navigation, and restoring focus when it closes. It defaults to
false. The optional `footer` slot holds actions. `closable` defaults to true;
when false, the close button, Escape, and backdrop do not dismiss the dialog.
The restart confirmation is an in-app example of the large managed dialog.

## SalButton

`variant` picks `primary` (default), `secondary`, `danger`, or `ghost`;
`size` is `sm`, `md` (default), or `lg`. `block` fills the container width,
and `disabled` sets the disabled attribute with the `is-disabled` style.
`iconOnly` defaults to false; set it for a square icon button with zero
horizontal padding, sized 32px, 40px, or 48px to match `size` and centered
through the button's flex layout. Add an `aria-label` whenever the button has
no visible text.
