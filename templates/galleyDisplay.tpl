{**
 * plugins/generic/jatsWizard/templates/galleyDisplay.tpl
 *
 * Embedded viewing of a JATS XML galley using JATSWizard's bundled Lens viewer.
 *}
<script src="{$jQueryUrl}"></script>
<script src="{$pluginLensPath}/lens.js?v={$pluginVersion|escape:'url'}"></script>
<script src="//cdnjs.cloudflare.com/ajax/libs/mathjax/2.7.5/MathJax.js?config=TeX-AMS-MML_HTMLorMML"></script>
<script type="text/javascript">{literal}
	(function() {
		var linkElement = document.createElement("link");
		linkElement.rel = "stylesheet";
		linkElement.href = "{/literal}{$pluginLensPath|escape:'javascript'}{literal}/lens.css?v={/literal}{$pluginVersion|escape:'javascript'}{literal}";
		document.head.appendChild(linkElement);

		$(document).ready(function() {
			var app = new Lens({
				document_url: "{/literal}{$xmlUrl|escape:'javascript'}{literal}"
			});
			app.start();
			window.app = app;
		});
	})();
{/literal}</script>
