<?php
/**
 * "Ci sta?" tool. Phase 1: the box and its place in every template. Engine + UI arrive in Phase 2.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

/**
 * HTML of the tool box.
 *
 * @param string $item Item type from front matter "item" (e.g. bed). '' = universal tool (home).
 * @return string
 */
function qm_tool( $item = '' ) {
	return sprintf(
		'<section class="qm-tool" id="ci-sta" aria-labelledby="ci-sta-titolo" data-qm-item="%s">'
		. '<h2 class="qm-tool__title" id="ci-sta-titolo">Ci sta?</h2>'
		. '<p class="qm-tool__lead">Inserisci le misure del tuo spazio e scopri se ci sta.</p>'
		. '<div class="qm-tool__body"><p class="qm-tool__soon">Lo strumento è in preparazione.</p></div>'
		. '</section>',
		esc_attr( sanitize_key( $item ) )
	);
}
