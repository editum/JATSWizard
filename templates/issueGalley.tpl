{**
 * plugins/generic/jatsWizard/templates/issueGalley.tpl
 *
 * Embedded viewing of an issue JATS XML galley.
 *}
{include file="frontend/components/header.tpl" pageTitleTranslated=$issue->getIssueSeries()|escape}

<div class="page">
	{capture assign="xmlUrl"}{url op="download" path=$issue->getBestIssueId($currentJournal)|to_array:$galley->getBestGalleyId($currentJournal) escape=false}{/capture}
	{include file=$displayTemplatePath xmlUrl=$xmlUrl}
</div>

{include file="frontend/components/footer.tpl"}
