<?php
namespace __PHP_NAMESPACE__\Modules\__COMPONENT_NAME__\ModuleTrait;

if ( ! defined( 'ABSPATH' ) ) {
	die( 'Direct access forbidden.' );
}

/**
 * Register module script data with Divi.
 */
trait ModuleScriptDataTrait {

	/**
	 * Set script data of __COMPONENT_NAME__ module.
	 *
	 * @param array $args {
	 *     An array of arguments.
	 *
	 *     @type string         $id            Module unique ID.
	 *     @type string         $name          Module name with namespace.
	 *     @type string         $selector      Module CSS selector.
	 *     @type array          $attrs         Module attributes.
	 *     @type int            $storeInstance The ID of instance where this block stored in BlockParserStore.
	 *     @type ModuleElements $elements      ModuleElements instance.
	 * }
	 * @return void
	 */
	public static function module_script_data( array $args ): void {
		$elements = $args['elements'];

		// Element Script Data Options.
		$elements->script_data(
			[
				'attrName' => 'module',
			]
		);
	}
}
