<form class="pkp_form" id="jatsWizardSettingsForm" method="post"
      action="{url router=$smarty.const.ROUTE_COMPONENT
                category="generic" plugin=$pluginName
                   op="manage"
                   verb="saveSettings"}">
    {csrf}

    {if $settingsError}
        <div class="pkp_form_error" style="background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:10px 12px;border-radius:4px;margin-bottom:14px;">
            {$settingsError|escape}
        </div>
    {/if}

    <div class="formSection">
        <label for="pipelineUrl">
            {translate key="plugins.generic.jatsWizard.settings.pipelineUrl"}
        </label>
        <input type="text"
               name="pipelineUrl"
               id="pipelineUrl"
               value="{$pipelineUrl|escape}"
               class="pkp_input_text"
               size="60"/>
        <p class="description">
            {translate key="plugins.generic.jatsWizard.settings.pipelineUrl.description"}
        </p>
    </div>

    <div class="formSection" style="margin-top:18px;padding-top:14px;border-top:1px solid #e5e7eb;">
        <label style="display:flex;align-items:center;gap:8px;font-weight:600;cursor:{if $conflictingXmlViewers|@count > 0 && !$enableXmlGalleyViewer}not-allowed{else}pointer{/if};">
            <input type="checkbox"
                   name="enableXmlGalleyViewer"
                   id="enableXmlGalleyViewer"
                   value="1"
                   {if $enableXmlGalleyViewer}checked="checked"{/if}
                   {if $conflictingXmlViewers|@count > 0 && !$enableXmlGalleyViewer}disabled="disabled"{/if} />
            <span>{translate key="plugins.generic.jatsWizard.settings.enableXmlGalleyViewer"}</span>
        </label>
        <p class="description" style="margin-top:6px;">
            {translate key="plugins.generic.jatsWizard.settings.enableXmlGalleyViewer.description"}
        </p>

        {if $conflictingXmlViewers|@count > 0}
            <div style="background:#fffbeb;border:1px solid #fcd34d;color:#92400e;padding:10px 12px;border-radius:4px;margin-top:10px;font-size:0.9em;line-height:1.45;">
                <strong>{translate key="plugins.generic.jatsWizard.settings.xmlViewerConflictTitle"}</strong>
                <p style="margin:6px 0 4px 0;">
                    {translate key="plugins.generic.jatsWizard.settings.xmlViewerConflictDesc"}
                </p>
                <ul style="margin:4px 0 0 18px;padding:0;">
                    {foreach from=$conflictingXmlViewers item=conflictPlugin}
                        <li><strong>{$conflictPlugin.displayName|escape}</strong> (<code>{$conflictPlugin.name|escape}</code>)</li>
                    {/foreach}
                </ul>
            </div>
        {/if}
    </div>

    <div class="formButtons">
        <button class="pkp_button submitFormButton" type="submit">
            {translate key="common.save"}
        </button>
    </div>
</form>

<script>
$(function () {
    $('#jatsWizardSettingsForm').pkpHandler('$.pkp.controllers.form.AjaxFormHandler');
});
</script>
