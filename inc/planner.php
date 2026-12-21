<?php
/**
 * Bedroom planner (front matter "item: planner", page /progettare-camera-da-letto/): to-scale SVG plan
 * with drag and rotate, passages coloured with the "Ci sta?" rules. Server-rendered shell (fixed-size
 * stage, no layout shift), item data inlined as JSON, and three ES modules loaded only on this page:
 * calc.js (rules, shared with the tool), plan.js (geometry), planner.js (UI). CSS inlined in the head.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

const QM_PLANNER_ITEM = 'planner';

/**
 * Is the current request the planner page?
 *
 * @return bool
 */
function qm_is_planner_page() {
	return is_page() && QM_PLANNER_ITEM === get_post_meta( get_queried_object_id(), '_qm_item', true );
}

/**
 * Inline the planner CSS in the head, on the planner page only.
 */
function qm_planner_css() {
	if ( ! qm_is_planner_page() ) {
		return;
	}
	$css = qm_read_file( 'assets/css/planner.css' );
	$css = (string) preg_replace( '#/\*.*?\*/#s', '', $css );
	$css = trim( (string) preg_replace( '/\s*\n\s*/', '', $css ) );
	if ( '' !== $css ) {
		echo '<style id="qm-planner">' . $css . "</style>\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static theme CSS.
	}
}
add_action( 'wp_head', 'qm_planner_css', 9 );

/**
 * Data the planner needs (sizes and thresholds, all from data/items with sources).
 *
 * @return array<string,mixed>
 */
function qm_planner_data() {
	$bed = qm_tool_data( 'bed' );
	unset( $bed['frame']['bySize'] );
	return array(
		'bed'        => $bed,
		'wardrobe'   => qm_tool_data( 'wardrobe' ),
		'door'       => array( 'accessibleWidth' => qm_tool_data( 'door' )['accessibleWidth'] ?? array( 'cm' => 80 ) ),
		'nightstand' => qm_tool_data( 'nightstand' ),
		'desk'       => qm_tool_data( 'desk' ),
	);
}

/**
 * Planner markup.
 *
 * @return string
 */
function qm_planner() {
	if ( function_exists( 'wp_enqueue_script_module' ) ) {
		wp_register_script_module( 'qm-calc', qm_asset_url( 'assets/js/calc.js' ), array(), null );
		wp_register_script_module( 'qm-plan', qm_asset_url( 'assets/js/plan.js' ), array(), null );
		wp_enqueue_script_module( 'qm-planner', qm_asset_url( 'assets/js/planner.js' ), array( 'qm-calc', 'qm-plan' ), null );
	}

	$data    = qm_planner_data();
	$options = '';
	foreach ( (array) ( $data['bed']['sizes'] ?? array() ) as $size ) {
		$options .= sprintf(
			'<option value="bed-%1$s">%2$s</option>',
			esc_attr( (string) $size['id'] ),
			esc_html( sprintf( 'Letto %s (%d × %d)', strtolower( (string) $size['label'] ), (int) $size['width'], (int) $size['length'] ) )
		);
	}
	$options = '<optgroup label="Letti">' . $options . '</optgroup><optgroup label="Altri mobili">'
		. '<option value="nightstand">Comodino</option><option value="wardrobe">Armadio</option>'
		. '<option value="desk">Scrivania</option><option value="door">Porta della camera</option></optgroup>';

	return sprintf(
		'<section class="qm-tool qm-plan" id="pianta" aria-labelledby="pianta-titolo">'
		. '<h2 class="qm-tool__title" id="pianta-titolo">Pianta della camera</h2>'
		. '<p class="qm-tool__lead">Scrivi le misure della stanza, poi trascina i mobili. I passaggi si colorano: verde comodo, giallo stretto, rosso troppo stretto.</p>'
		. '<div class="qm-tool__row">%1$s%2$s</div>'
		. '<div class="qm-plan__stage"><svg class="qm-plan__svg" viewBox="-24 -24 398 448" role="group" aria-label="Pianta in scala della camera: seleziona un mobile con il tasto Tab, spostalo con le frecce"></svg></div>'
		. '<p class="qm-plan__help">Trascina un mobile per spostarlo, toccalo per ruotarlo o cambiarne le misure. Le misure dei letti includono la struttura con contenitore.</p>'
		. '<div class="qm-plan__sel" hidden></div>'
		. '<div class="qm-plan__addrow"><div class="qm-field"><label for="qm-plan-add">Aggiungi alla pianta</label><select class="qm-input" id="qm-plan-add">%3$s</select></div>'
		. '<button class="qm-btn qm-plan__add" type="button">Aggiungi</button><button class="qm-btn qm-btn--ghost qm-plan__reset" type="button">Ricomincia</button></div>'
		. '<p class="qm-plan__status qm-sr" aria-live="polite"></p>'
		. '<div class="qm-tool__out qm-plan__out" aria-live="polite"><p class="qm-tool__hint">Il risultato appare qui.</p>'
		. '<noscript><p class="qm-tool__hint">Per usare la pianta attiva JavaScript nel browser.</p></noscript></div>'
		. '<script type="application/json" class="qm-plan__data">%4$s</script>'
		. '</section>',
		qm_tool_cm_field( 'qm-plan-w', 'Larghezza della stanza (cm)' ),
		qm_tool_cm_field( 'qm-plan-d', 'Lunghezza della stanza (cm)' ),
		$options,
		wp_json_encode( $data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES )
	);
}
