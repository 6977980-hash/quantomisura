<?php
/**
 * "Ci sta?" tool: server-rendered form (no layout shift, works as a plain form without JS),
 * item data inlined as JSON (the .htaccess blocks /data), and the two ES modules
 * (assets/js/calc.js = pure maths, assets/js/tool.js = UI) loaded only where the tool is.
 *
 * Front matter "item" picks the tool: bed, mattress, shower, door, table, chair, wardrobe, washer, fridge, dishwasher. A suffix
 * preselects a size: "bed-matrimoniale" = bed tool with the double bed selected. Several tools joined by "_" ("chair_table")
 * share one box with a picker, the first one open. '' = universal tool (home).
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

/**
 * Tool types in picker order, with their Italian label.
 *
 * @return array<string,string>
 */
function qm_tool_types() {
	return array(
		'bed'        => 'Letto',
		'mattress'   => 'Materasso',
		'shower'     => 'Piatto doccia',
		'door'       => 'Porta interna',
		'table'      => 'Tavolo da pranzo',
		'chair'      => 'Altezza sedia e tavolo',
		'wardrobe'   => 'Letto e armadio',
		'washer'     => 'Lavatrice',
		'fridge'     => 'Frigorifero',
		'dishwasher' => 'Lavastoviglie',
	);
}

/**
 * Tool types whose data is not inlined (I-03): the fridge table (thousands of EPREL models, ~8 KB
 * gzipped) would push the home page and the fridge page over the 30 KB JS budget. Their panel
 * carries data-qm-src instead, and assets/js/tool.js fetches the data when the user starts on that
 * panel (first focus, picker choice, example or "Verifica"). The file is assets/data/<type>.json
 * (the .htaccess blocks /data), written by tooling/scripts/client-data.js;
 * tests/unit/client-data.test.js checks it matches data/items.
 *
 * @return string[]
 */
function qm_tool_lazy_types() {
	return array( 'fridge' );
}

/**
 * Example spaces for the appliance tools (I-04): a label and the field values it fills in.
 * They are only sample inputs (the user's space), not product sizes or rules: the result comes
 * from the same EPREL data as a typed-in space.
 *
 * @param string $type Tool type.
 * @return array<int,array{label:string,values:array<string,string>}>
 */
function qm_tool_examples( $type ) {
	$examples = array(
		'washer'     => array(
			array(
				'Spazio piccolo',
				array(
					'qm-was-w' => '45',
					'qm-was-d' => '65',
				),
			),
			array(
				'Spazio medio',
				array(
					'qm-was-w' => '62',
					'qm-was-d' => '62',
				),
			),
			array(
				'Sotto un piano',
				array(
					'qm-was-w' => '65',
					'qm-was-d' => '60',
					'qm-was-h' => '85',
				),
			),
		),
		'fridge'     => array(
			array(
				'Spazio stretto',
				array(
					'qm-fri-type' => 'libero',
					'qm-fri-w'    => '58',
					'qm-fri-h'    => '180',
					'qm-fri-d'    => '65',
				),
			),
			array(
				'Spazio medio',
				array(
					'qm-fri-type' => 'libero',
					'qm-fri-w'    => '70',
					'qm-fri-h'    => '190',
					'qm-fri-d'    => '70',
				),
			),
			array(
				'Spazio grande',
				array(
					'qm-fri-type' => 'libero',
					'qm-fri-w'    => '100',
					'qm-fri-h'    => '190',
					'qm-fri-d'    => '80',
				),
			),
			array(
				'Nicchia da incasso',
				array(
					'qm-fri-type' => 'incasso',
					'qm-fri-w'    => '56',
					'qm-fri-h'    => '178',
					'qm-fri-d'    => '55',
				),
			),
		),
		'chair'      => array(
			array(
				'Tavolo 75, sedia 45',
				array(
					'qm-cha-table' => '75',
					'qm-cha-seat'  => '45',
				),
			),
			array(
				'Tavolo con fascia e braccioli',
				array(
					'qm-cha-table' => '76',
					'qm-cha-seat'  => '46',
					'qm-cha-under' => '68',
					'qm-cha-arms'  => '70',
				),
			),
			array(
				'Bancone e sgabello',
				array(
					'qm-cha-table' => '110',
					'qm-cha-seat'  => '75',
				),
			),
		),
		'dishwasher' => array(
			array(
				'Vano da 60 cm',
				array(
					'qm-dish-type' => 'incasso',
					'qm-dish-w'    => '60',
					'qm-dish-h'    => '82',
					'qm-dish-d'    => '57',
				),
			),
			array(
				'Vano da 45 cm',
				array(
					'qm-dish-type' => 'incasso',
					'qm-dish-w'    => '45',
					'qm-dish-h'    => '82',
					'qm-dish-d'    => '57',
				),
			),
			array(
				'Sul piano (compatta)',
				array(
					'qm-dish-type' => 'libero',
					'qm-dish-w'    => '55',
					'qm-dish-h'    => '50',
					'qm-dish-d'    => '50',
				),
			),
		),
	);
	$out      = array();
	foreach ( $examples[ $type ] ?? array() as $example ) {
		$out[] = array(
			'label'  => $example[0],
			'values' => $example[1],
		);
	}
	return $out;
}

/**
 * Example buttons of one tool type ('' when it has none). They fill the fields and run the check
 * (assets/js/tool.js); the panel's other text fields are emptied first.
 *
 * @param string $type Tool type.
 * @return string
 */
function qm_tool_examples_html( $type ) {
	$buttons = '';
	foreach ( qm_tool_examples( $type ) as $example ) {
		$buttons .= sprintf(
			' <button class="qm-chip" type="button" data-qm-ex="%1$s">%2$s</button>',
			esc_attr( (string) wp_json_encode( $example['values'] ) ),
			esc_html( $example['label'] )
		);
	}
	return '' === $buttons ? '' : '<p class="qm-tool__ex"><span class="qm-tool__ex-label">Prova un esempio:</span>' . $buttons . '</p>';
}

/**
 * Split an item key into tool type and preselected variant.
 *
 * @param string $item Item key, e.g. "bed-matrimoniale".
 * @return array{type:string,variant:string} type '' = unknown/universal.
 */
function qm_tool_parse_item( $item ) {
	$item = explode( '_', sanitize_key( $item ) )[0];
	foreach ( array_keys( qm_tool_types() ) as $type ) {
		if ( $item === $type ) {
			return array(
				'type'    => $type,
				'variant' => '',
			);
		}
		if ( str_starts_with( $item, $type . '-' ) ) {
			return array(
				'type'    => $type,
				'variant' => substr( $item, strlen( $type ) + 1 ),
			);
		}
	}
	return array(
		'type'    => '',
		'variant' => '',
	);
}

/**
 * Tool types of one box: one per "_"-separated part of the item key that names a known tool.
 * Empty for '' (the home page shows them all).
 *
 * @param string $item Item key, e.g. "chair_table".
 * @return string[]
 */
function qm_tool_item_types( $item ) {
	$types = array();
	foreach ( explode( '_', sanitize_key( $item ) ) as $part ) {
		$type = qm_tool_parse_item( $part )['type'];
		if ( '' !== $type && ! in_array( $type, $types, true ) ) {
			$types[] = $type;
		}
	}
	return $types;
}

/**
 * Item data from data/items/<type>.json (cached per request). Empty array when missing/broken.
 *
 * @param string $type Tool type.
 * @return array<string,mixed>
 */
function qm_tool_data( $type ) {
	static $cache = array();
	if ( ! isset( $cache[ $type ] ) ) {
		$data           = json_decode( qm_read_file( 'data/items/' . sanitize_key( $type ) . '.json' ), true );
		$cache[ $type ] = is_array( $data ) ? $data : array();
	}
	return $cache[ $type ];
}

/**
 * Item data without the "source" and "note" keys: they document the numbers in the repo, no script reads them.
 *
 * @param array<int|string,mixed> $data Item data.
 * @return array<int|string,mixed>
 */
function qm_tool_without_sources( $data ) {
	unset( $data['source'], $data['note'] );
	return array_map(
		static function ( $value ) {
			return is_array( $value ) ? qm_tool_without_sources( $value ) : $value;
		},
		$data
	);
}

/**
 * Item data as the page inlines it: appliance model rows go out as columns
 * ({"cols": [[widths], [depths], …]}), about a third smaller gzipped, so the fridge page stays
 * under the 30 KB JS budget. assets/js/calc.js unpackRows() turns them back into rows.
 *
 * @param array $data Item data from qm_tool_data().
 * @return array
 */
function qm_tool_client_data( $data ) {
	$data = qm_tool_without_sources( $data );
	if ( empty( $data['models']['rows'] ) || ! is_array( $data['models']['rows'] ) ) {
		return $data;
	}
	$rows = $data['models']['rows'];
	$cols = array();
	foreach ( $rows as $row ) {
		foreach ( array_values( (array) $row ) as $i => $value ) {
			$cols[ $i ][] = $value;
		}
	}
	unset( $data['models']['rows'] );
	$data['models']['cols'] = $cols;
	return $data;
}

/**
 * Load the tool modules (once). calc.js is mapped as the bare specifier "qm-calc" through
 * the WordPress import map, so both files keep their own content-hash URL. appliances.js (rules for
 * washers, fridges and dishwashers) is imported by tool.js only when one of them is chosen.
 */
function qm_tool_enqueue() {
	static $done = false;
	if ( $done || ! function_exists( 'wp_enqueue_script_module' ) ) {
		return;
	}
	$done = true;
	wp_register_script_module( 'qm-calc', qm_asset_url( 'assets/js/calc.js' ), array(), null );
	wp_register_script_module( 'qm-appliances', qm_asset_url( 'assets/js/appliances.js' ), array(), null );
	wp_enqueue_script_module(
		'qm-tool',
		qm_asset_url( 'assets/js/tool.js' ),
		array(
			'qm-calc',
			array(
				'id'     => 'qm-appliances',
				'import' => 'dynamic',
			),
		),
		null
	);
}

/**
 * One cm input field.
 *
 * @param string $id    Input id (unique on the page).
 * @param string $label Visible label (already includes the unit).
 * @param string $hint  Optional help text under the label.
 * @return string
 */
function qm_tool_cm_field( $id, $label, $hint = '' ) {
	$describedby = $id . '-err' . ( '' !== $hint ? ' ' . $id . '-hint' : '' );
	return sprintf(
		'<div class="qm-field"><label for="%1$s">%2$s</label>%3$s'
		. '<input class="qm-input" id="%1$s" name="%1$s" type="text" inputmode="decimal" autocomplete="off" aria-describedby="%4$s">'
		. '<p class="qm-field__err" id="%1$s-err"></p></div>',
		esc_attr( $id ),
		esc_html( $label ),
		'' !== $hint ? '<p class="qm-field__hint" id="' . esc_attr( $id ) . '-hint">' . esc_html( $hint ) . '</p>' : '',
		esc_attr( $describedby )
	);
}

/**
 * One select field.
 *
 * @param string                $id       Select id.
 * @param string                $label    Visible label.
 * @param array<string,string>  $options  value => label.
 * @param string                $selected Selected value.
 * @return string
 */
function qm_tool_select( $id, $label, $options, $selected ) {
	$html = '';
	foreach ( $options as $value => $text ) {
		$html .= sprintf(
			'<option value="%1$s"%2$s>%3$s</option>',
			esc_attr( (string) $value ),
			selected( (string) $value, $selected, false ),
			esc_html( $text )
		);
	}
	return sprintf(
		'<div class="qm-field"><label for="%1$s">%2$s</label><select class="qm-input" id="%1$s" name="%1$s">%3$s</select></div>',
		esc_attr( $id ),
		esc_html( $label ),
		$html
	);
}

/**
 * Fields of one tool type.
 *
 * @param string $type    Tool type.
 * @param string $variant Preselected size id ('' = data default).
 * @return string
 */
function qm_tool_fields( $type, $variant ) {
	$data = qm_tool_data( $type );
	switch ( $type ) {
		case 'bed':
			$sizes = array();
			foreach ( (array) ( $data['sizes'] ?? array() ) as $size ) {
				$sizes[ (string) $size['id'] ] = sprintf( '%s (%d × %d cm)', $size['label'], $size['width'], $size['length'] );
			}
			$selected = isset( $sizes[ $variant ] ) ? $variant : (string) ( $data['default'] ?? '' );
			$types    = array();
			foreach ( (array) ( $data['frame']['types'] ?? array() ) as $type ) {
				$types[ (string) $type['id'] ] = (string) $type['label'];
			}
			return qm_tool_select( 'qm-bed-size', 'Letto (misura del materasso)', $sizes, $selected )
				. qm_tool_select( 'qm-bed-type', 'Tipo di letto', $types, (string) ( $data['frame']['default'] ?? '' ) )
				. '<div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-bed-w', 'Larghezza della parete (cm)', 'La parete dove va la testata.' )
				. qm_tool_cm_field( 'qm-bed-d', 'Profondità della stanza (cm)', 'Dalla parete della testata a quella di fronte.' )
				. '</div>'
				. qm_tool_select(
					'qm-bed-pos',
					'Posizione del letto',
					array(
						'testata' => 'Testata al muro, due lati liberi',
						'lato'    => 'Testata e un lato al muro',
						'centro'  => 'Al centro, lontano dai muri',
					),
					'testata'
				)
				. '<details class="qm-tool__more"><summary>Conosci l\'ingombro reale del letto?</summary><div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-bed-rw', 'Larghezza totale del letto (cm)' )
				. qm_tool_cm_field( 'qm-bed-rl', 'Lunghezza totale del letto (cm)' )
				. '</div></details>';
		case 'mattress':
			return '<div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-mat-w', 'Larghezza interna della rete (cm)', 'Misura dentro il giroletto.' )
				. qm_tool_cm_field( 'qm-mat-l', 'Lunghezza interna della rete (cm)' )
				. '</div>';
		case 'shower':
			return '<div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-sho-w', 'Larghezza della nicchia (cm)' )
				. qm_tool_cm_field( 'qm-sho-d', 'Profondità della nicchia (cm)' )
				. '</div>';
		case 'door':
			return '<div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-door-w', 'Larghezza del foro nel muro (cm)' )
				. qm_tool_cm_field( 'qm-door-h', 'Altezza del foro nel muro (cm)', 'Dal pavimento finito.' )
				. '</div>';
		case 'table':
			$people = array();
			foreach ( (array) ( $data['people'] ?? array() ) as $n ) {
				$people[ (string) $n ] = $n . ' persone';
			}
			$shapes = array();
			foreach ( (array) ( $data['shapes'] ?? array() ) as $key => $shape ) {
				$shapes[ (string) $key ] = (string) $shape['label'];
			}
			return '<div class="qm-tool__row">'
				. qm_tool_select( 'qm-tab-n', 'Quante persone?', $people, '4' )
				. qm_tool_select( 'qm-tab-shape', 'Forma del tavolo', $shapes, 'rettangolare' )
				. '</div><div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-tab-w', 'Larghezza dello spazio (cm)' )
				. qm_tool_cm_field( 'qm-tab-l', 'Lunghezza dello spazio (cm)' )
				. '</div>';
		case 'chair':
			return '<div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-cha-table', 'Altezza del tavolo (cm)', 'Da terra al piano, sopra.' )
				. qm_tool_cm_field( 'qm-cha-seat', 'Altezza della seduta (cm)', 'Da terra al centro della seduta.' )
				. '</div><div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-cha-under', 'Spazio sotto il tavolo (cm, facoltativo)', 'Da terra al bordo più basso sotto il piano: fascia o piano.' )
				. qm_tool_cm_field( 'qm-cha-arms', 'Altezza dei braccioli (cm, facoltativa)', 'Solo per sedie con braccioli: da terra al bracciolo.' )
				. '</div>';
		case 'wardrobe':
			return '<div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-war-room', 'Profondità della stanza (cm)', 'Dalla parete della testata alla parete dell\'armadio.' )
				. qm_tool_cm_field( 'qm-war-bed', 'Lunghezza totale del letto (cm)', qm_tool_bed_length_hint() )
				. '</div><div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-war-depth', 'Profondità dell\'armadio (cm)', 'Se non la sai lascia vuoto: usiamo 60 cm.' )
				. qm_tool_select(
					'qm-war-doors',
					'Tipo di ante',
					array(
						'battente'   => 'Ante a battente',
						'scorrevole' => 'Ante scorrevoli',
					),
					'battente'
				)
				. '</div>'
				. qm_tool_cm_field( 'qm-war-door', 'Larghezza di un\'anta (cm, solo battente)', 'Di solito 45–60 cm. Se lasci vuoto usiamo 50 cm.' );
		case 'washer':
			return '<div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-was-w', 'Larghezza dello spazio (cm)', 'Da parete a parete, o tra i mobili.' )
				. qm_tool_cm_field( 'qm-was-d', 'Profondità dello spazio (cm)', 'Dal muro dietro al filo davanti.' )
				. '</div>'
				. qm_tool_cm_field( 'qm-was-h', 'Altezza fino al piano (cm, facoltativa)', 'Solo se sopra c\'è un piano di lavoro o un mobile. Altrimenti lascia vuoto.' );
		case 'fridge':
			return qm_tool_select(
				'qm-fri-type',
				'Che spazio hai?',
				array(
					'libero'  => 'Spazio libero (frigorifero a libera installazione)',
					'incasso' => 'Nicchia in un mobile colonna (frigorifero da incasso)',
				),
				'libero'
			)
				. '<div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-fri-w', 'Larghezza dello spazio (cm)', 'Tra le pareti o i mobili.' )
				. qm_tool_cm_field( 'qm-fri-h', 'Altezza dello spazio (cm)', 'Dal pavimento al pensile o al soffitto.' )
				. '</div>'
				. qm_tool_cm_field( 'qm-fri-d', 'Profondità dello spazio (cm)', 'Dal muro dietro al filo davanti.' );
		case 'dishwasher':
			return qm_tool_select(
				'qm-dish-type',
				'Che spazio hai?',
				array(
					'incasso' => 'Vano sotto il piano della cucina (lavastoviglie da incasso)',
					'libero'  => 'Spazio libero (lavastoviglie a libera installazione)',
				),
				'incasso'
			)
				. '<div class="qm-tool__row">'
				. qm_tool_cm_field( 'qm-dish-w', 'Larghezza dello spazio (cm)', 'Tra i mobili o le pareti.' )
				. qm_tool_cm_field( 'qm-dish-h', 'Altezza dello spazio (cm)', 'Dal pavimento al piano di lavoro (sotto).' )
				. '</div>'
				. qm_tool_cm_field( 'qm-dish-d', 'Profondità dello spazio (cm)', 'Dal muro dietro al filo dei mobili.' );
	}
	return '';
}

/**
 * Hint under the wardrobe tool's bed length: the study median length of a 160 × 190 bed with storage
 * (data/items/bed.json frame.bySize), so the hint and the bed-frame study say the same number.
 *
 * @return string
 */
function qm_tool_bed_length_hint() {
	foreach ( (array) ( qm_tool_data( 'bed' )['frame']['bySize']['rows'] ?? array() ) as $row ) {
		if ( 160 === $row[0] && 190 === $row[1] && 'contenitore' === $row[2] ) {
			return sprintf( 'Con la struttura: un matrimoniale 160 × 190 con contenitore è lungo circa %s cm (mediana del nostro studio).', number_format_i18n( $row[5] ) );
		}
	}
	return 'Con la struttura, non solo il materasso: la misura è nella scheda del letto.';
}

/**
 * HTML of the tool box.
 *
 * @param string $item Item key from front matter "item" (e.g. bed, bed-matrimoniale). '' = universal tool (home).
 * @return string
 */
function qm_tool( $item = '' ) {
	$parsed = qm_tool_parse_item( $item );
	$home   = '' === $parsed['type'];
	$types  = $home ? array_keys( qm_tool_types() ) : qm_tool_item_types( $item );
	$active = $home ? 'bed' : $parsed['type'];

	$data   = array();
	$panels = '';
	foreach ( $types as $type ) {
		$src = '';
		if ( in_array( $type, qm_tool_lazy_types(), true ) ) {
			$src = ' data-qm-src="' . esc_url( qm_asset_url( 'assets/data/' . $type . '.json' ) ) . '"';
		} else {
			$data[ $type ] = qm_tool_client_data( qm_tool_data( $type ) );
		}
		$is_active = $type === $active;
		$panels   .= sprintf(
			'<fieldset class="qm-tool__panel" data-qm-panel="%1$s"%2$s%3$s><legend class="qm-sr">%4$s</legend>%5$s%6$s</fieldset>',
			esc_attr( $type ),
			$src,
			$is_active ? '' : ' hidden disabled',
			esc_html( qm_tool_types()[ $type ] ),
			qm_tool_examples_html( $type ),
			qm_tool_fields( $type, $is_active ? $parsed['variant'] : '' )
		);
	}

	$picker = '';
	if ( count( $types ) > 1 ) {
		$picker = qm_tool_select( 'qm-tool-type', 'Cosa vuoi controllare?', array_intersect_key( qm_tool_types(), array_flip( $types ) ), $active );
	}

	qm_tool_enqueue();

	return sprintf(
		'<section class="qm-tool" id="ci-sta" aria-labelledby="ci-sta-titolo" data-qm-item="%1$s">'
		. '<h2 class="qm-tool__title" id="ci-sta-titolo">Ci sta?</h2>'
		. '<p class="qm-tool__lead">Inserisci le misure del tuo spazio e scopri se ci sta.</p>'
		. '<form class="qm-tool__form" method="post" action="#ci-sta" novalidate>%2$s%3$s'
		. '<button class="qm-btn qm-tool__go" type="submit">Verifica</button></form>'
		. '<div class="qm-tool__out" aria-live="polite"><p class="qm-tool__hint">Il risultato appare qui.</p>'
		. '<noscript><p class="qm-tool__hint">Per usare lo strumento attiva JavaScript nel browser.</p></noscript></div>'
		. '<script type="application/json" class="qm-tool__data">%4$s</script>'
		. '</section>',
		esc_attr( sanitize_key( $item ) ),
		$picker,
		$panels,
		wp_json_encode( $data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES )
	);
}
