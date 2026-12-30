<?php
/**
 * Room planner (front matter "item: planner", page /progettare-camera-da-letto/): to-scale SVG plan
 * with drag and rotate, passages coloured with the "Ci sta?" rules. Server-rendered shell (fixed-size
 * stage, no layout shift), item data inlined as JSON, and three ES modules loaded only on this page:
 * calc.js (rules, shared with the tool), plan.js (geometry), planner.js (UI); planner-png.js and planner-layouts.js
 * (ready layouts) only on click,
 * planner-panel.js (sizes of a piece) on the first selection. CSS inlined in the head.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

const QM_PLANNER_ITEM = 'planner';
/** Slug of the planner page (menu entry). */
const QM_PLANNER_SLUG = 'progettare-camera-da-letto';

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
	unset( $bed['frame']['real'] );
	$data = array(
		'bed'      => $bed,
		'wardrobe' => array_merge( qm_tool_data( 'wardrobe' ), array( 'label' => 'Armadio' ) ),
		'door'     => array(
			'label' => 'Porta',
			'width' => qm_tool_data( 'door' )['accessibleWidth'] ?? array( 'cm' => 80 ),
			'small' => min( array_column( qm_tool_data( 'door' )['sizes'], 'width' ) ),
		),
		'table'    => qm_planner_table(),
	);
	foreach ( array( 'nightstand', 'desk', 'chest', 'sofa', 'radiator', 'window' ) as $type ) {
		$data[ $type ] = qm_tool_data( $type );
	}
	return array_map( 'qm_tool_client_data', $data );
}

/**
 * Dining tables for the planner: the rectangular sizes and the clearance of the table tool.
 *
 * @return array<string,mixed>
 */
function qm_planner_table() {
	$table = qm_tool_data( 'table' );
	$sizes = array();
	foreach ( (array) ( $table['shapes']['rettangolare']['sizes'] ?? array() ) as $people => $size ) {
		$sizes[] = array(
			'id'    => (string) $people,
			'width' => $size[0],
			'depth' => $size[1],
		);
	}
	return array(
		'label'     => 'Tavolo',
		'sizes'     => $sizes,
		'clearance' => $table['clearance'] ?? array(),
	);
}

/**
 * Example living room as a plan code (format: encodePlan() in plan.js): 350 × 500 cm with a sofa for
 * three, a table for four, window with a radiator below, door. Sizes from data/items.
 *
 * @param array<string,mixed> $data Planner data.
 * @return string
 */
function qm_planner_living_example( $data ) {
	$room     = array( 350, 500 );
	$sofa     = $data['sofa']['sizes'][1];
	$table    = $data['table']['sizes'][0];
	$radiator = array( $data['radiator']['width']['cm'], $data['radiator']['depth']['cm'] );
	$window   = $data['window']['width']['cm'];
	$centre   = static function ( $width ) use ( $room ) {
		return ( $room[0] - $width ) / 2;
	};
	return implode(
		'_',
		array(
			implode( 'x', $room ),
			implode( ',', array( 'd', $centre( $sofa['width'] ), 0, $sofa['width'], $sofa['depth'], 0 ) ),
			implode( ',', array( 't', $centre( $table['width'] ), 300, $table['width'], $table['depth'], 0 ) ),
			implode( ',', array( 'r', $centre( $radiator[0] ), $room[1] - $radiator[1], $radiator[0], $radiator[1], 180 ) ),
			implode( ',', array( 'f', 's', $centre( $window ), $window, 's' ) ),
			implode( ',', array( 'p', 'w', 190, $data['door']['width']['cm'], 'e' ) ),
		)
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
		wp_register_script_module( 'qm-plan-png', qm_asset_url( 'assets/js/planner-png.js' ), array(), null );
		wp_register_script_module( 'qm-plan-layouts', qm_asset_url( 'assets/js/planner-layouts.js' ), array(), null );
		wp_register_script_module( 'qm-plan-panel', qm_asset_url( 'assets/js/planner-panel.js' ), array(), null );
		wp_register_script_module( 'qm-plan-route', qm_asset_url( 'assets/js/planner-route.js' ), array(), null );
		wp_enqueue_script_module(
			'qm-planner',
			qm_asset_url( 'assets/js/planner.js' ),
			array(
				'qm-calc',
				'qm-plan',
				array(
					'id'     => 'qm-plan-png',
					'import' => 'dynamic',
				),
				array(
					'id'     => 'qm-plan-layouts',
					'import' => 'dynamic',
				),
				array(
					'id'     => 'qm-plan-panel',
					'import' => 'dynamic',
				),
				array(
					'id'     => 'qm-plan-route',
					'import' => 'dynamic',
				),
			),
			null
		);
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
	$living = '';
	foreach ( (array) $data['sofa']['sizes'] as $size ) {
		$living .= sprintf( '<option value="sofa-%1$s">%2$s</option>', esc_attr( $size['id'] ), esc_html( $size['label'] ) );
	}
	foreach ( (array) $data['table']['sizes'] as $size ) {
		$living .= sprintf( '<option value="table-%1$s">%2$s</option>', esc_attr( $size['id'] ), esc_html( sprintf( 'Tavolo per %s persone (%d × %d)', $size['id'], $size['width'], $size['depth'] ) ) );
	}
	$options = '<optgroup label="Letti">' . $options . '</optgroup><optgroup label="Altri mobili della camera">'
		. '<option value="nightstand">Comodino</option><option value="wardrobe">Armadio</option>'
		. '<option value="chest">Comò (cassettiera)</option><option value="desk">Scrivania</option></optgroup>'
		. '<optgroup label="Soggiorno">' . $living . '</optgroup>'
		. '<optgroup label="Stanza"><option value="door">Porta</option><option value="window">Finestra</option>'
		. '<option value="radiator">Termosifone</option></optgroup>';

	return sprintf(
		'<section class="qm-tool qm-plan" id="pianta" aria-labelledby="pianta-titolo">'
		. '<h2 class="qm-tool__title" id="pianta-titolo">Pianta della stanza</h2>'
		. '<p class="qm-tool__lead">Scrivi le misure della stanza, poi trascina i mobili. I passaggi si colorano: verde comodo, giallo stretto, rosso troppo stretto.</p>'
		. '<div class="qm-tool__row">%1$s%2$s</div>'
		. '<p class="qm-plan__verdict"></p>'
		. '<div class="qm-plan__stage"><svg class="qm-plan__svg" viewBox="-24 -24 398 448" role="group" aria-label="Pianta in scala della stanza: seleziona un mobile con il tasto Tab, spostalo con le frecce"></svg></div>'
		. '<div class="qm-plan__sel" hidden></div>'
		. '<p class="qm-plan__help">Trascina un mobile per spostarlo, toccalo per ruotarlo o cambiarne le misure. Le misure dei letti includono la struttura con contenitore.</p>'
		. '<p class="qm-plan__autoline"><button class="qm-btn qm-plan__autobtn" type="button">Proponi disposizioni</button>'
		. '<button class="qm-btn qm-btn--ghost qm-plan__undo" type="button" aria-disabled="true">Annulla</button>'
		. '<button class="qm-btn qm-btn--ghost qm-plan__redo" type="button" aria-disabled="true">Ripeti</button></p>'
		. '<p class="qm-plan__status" aria-live="polite"></p>'
		. '<div class="qm-plan__auto" aria-live="polite" hidden></div>'
		. '<div class="qm-plan__addrow"><div class="qm-field"><label for="qm-plan-add">Aggiungi alla pianta</label><select class="qm-input" id="qm-plan-add">%3$s</select></div>'
		. '<button class="qm-btn qm-plan__add" type="button">Aggiungi</button><button class="qm-btn qm-btn--ghost qm-plan__reset" type="button">Ricomincia</button>'
		. '<button class="qm-btn qm-btn--ghost qm-plan__living" type="button" data-plan="%5$s">Esempio soggiorno</button></div>'
		. '<p class="qm-plan__mineline"><button class="qm-btn qm-btn--ghost qm-plan__mine" type="button" hidden>Torna alla mia pianta salvata</button></p>'
		. '<div class="qm-tool__out qm-plan__out" aria-live="polite"><p class="qm-tool__hint">Il risultato appare qui.</p>'
		. '<noscript><p class="qm-tool__hint">Per usare la pianta attiva JavaScript nel browser.</p></noscript></div>'
		. '<div class="qm-plan__btns"><button class="qm-btn qm-btn--ghost qm-plan__link" type="button">Copia link della pianta</button>'
		. '<button class="qm-btn qm-btn--ghost qm-plan__png" type="button">Scarica immagine (PNG)</button></div>'
		. '<p class="qm-plan__help qm-plan__saved">La pianta resta salvata in questo browser: la ritrovi quando torni sulla pagina.</p>'
		. '<script type="application/json" class="qm-plan__data">%4$s</script>'
		. '</section>',
		qm_tool_cm_field( 'qm-plan-w', 'Larghezza della stanza (cm)' ),
		qm_tool_cm_field( 'qm-plan-d', 'Lunghezza della stanza (cm)' ),
		$options,
		wp_json_encode( $data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ),
		esc_attr( qm_planner_living_example( $data ) )
	);
}
