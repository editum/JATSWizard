<?php

/**
 * @file classes/JatsXmlPatchApplier.inc.php
 *
 * PHP 7.3/7.4 OJS-compatible XML patch applier mirroring
 * App\Service\DocConversion\Dom\JatsXmlPatchApplier in docxtojats-pipeline.
 * Used when <front> is regenerated locally (refreshFront / unpack) so manual
 * front patches always take precedence.
 */

class JatsXmlPatchApplier
{
    private static $namespaces = [
        'xml'   => 'http://www.w3.org/XML/1998/namespace',
        'xlink' => 'http://www.w3.org/1999/xlink',
        'mml'   => 'http://www.w3.org/1998/Math/MathML',
        'ali'   => 'http://www.niso.org/schemas/ali/1.0/',
        'xsi'   => 'http://www.w3.org/2001/XMLSchema-instance',
    ];

    /**
     * Filters a patch catalog returning only patches targeting <front>.
     *
     * @param array $patches
     * @return array
     */
    public static function filterFrontPatches($patches)
    {
        if (!is_array($patches)) {
            return [];
        }
        $front = [];
        foreach ($patches as $patch) {
            if (!is_array($patch)) {
                continue;
            }
            $section = isset($patch['section']) ? (string) $patch['section'] : '';
            $xpath = isset($patch['xpath']) ? (string) $patch['xpath'] : '';
            $parentXpath = isset($patch['parentXpath']) ? (string) $patch['parentXpath'] : '';
            if (
                $section === 'front' ||
                strpos($xpath, '/article/front') === 0 ||
                strpos($parentXpath, '/article/front') === 0
            ) {
                $front[] = $patch;
            }
        }
        return $front;
    }

    /**
     * Applies patches sequentially onto the given DOMDocument.
     *
     * @param DOMDocument $dom
     * @param array $patches
     * @return array
     */
    public function apply(DOMDocument $dom, array $patches)
    {
        $appliedCount = 0;
        $invalidCount = 0;
        $updatedPatches = [];

        foreach ($patches as $rawPatch) {
            if (!is_array($rawPatch)) {
                continue;
            }
            $patch = $rawPatch;
            $op = isset($patch['op']) ? (string) $patch['op'] : '';
            $result = ['ok' => false, 'reason' => 'unsupported_op'];

            switch ($op) {
                case 'edit_content':
                    $result = $this->applyEditContent($dom, $patch);
                    break;
                case 'edit_attrs':
                    $result = $this->applyEditAttrs($dom, $patch);
                    break;
                case 'insert_element':
                    $result = $this->applyInsertElement($dom, $patch);
                    break;
                case 'delete_element':
                    $result = $this->applyDeleteElement($dom, $patch);
                    break;
            }

            if ($result['ok']) {
                $patch['status'] = 'applied';
                $patch['invalidReason'] = null;
                $appliedCount++;
            } else {
                $patch['status'] = 'invalid';
                $patch['invalidReason'] = $result['reason'];
                $invalidCount++;
            }

            $updatedPatches[] = $patch;
        }

        return [
            'total'   => count($updatedPatches),
            'applied' => $appliedCount,
            'invalid' => $invalidCount,
            'patches' => $updatedPatches,
        ];
    }

    private function applyEditContent(DOMDocument $dom, array $patch)
    {
        $xpath = isset($patch['xpath']) ? (string) $patch['xpath'] : '';
        $tag = isset($patch['tag']) ? $patch['tag'] : null;
        $resolved = $this->resolveSingleElement($dom, $xpath, $tag);
        if (!$resolved['ok']) {
            return $resolved;
        }
        /** @var DOMElement $node */
        $node = $resolved['node'];

        if (array_key_exists('originalXml', $patch) && $patch['originalXml'] !== null) {
            $currentCanonical = $this->canonicalInnerXml($node);
            $expectedCanonical = $this->canonicalFragment((string) $patch['originalXml']);
            if ($expectedCanonical === null || $currentCanonical !== $expectedCanonical) {
                return ['ok' => false, 'reason' => 'content_changed'];
            }
        }

        $newXml = isset($patch['newXml']) ? (string) $patch['newXml'] : '';
        $fragmentNodes = $this->parseXmlFragment($dom, $newXml);
        if ($fragmentNodes === null) {
            return ['ok' => false, 'reason' => 'invalid_xml'];
        }

        while ($node->firstChild) {
            $node->removeChild($node->firstChild);
        }
        foreach ($fragmentNodes as $child) {
            $node->appendChild($child);
        }

        return ['ok' => true, 'reason' => null];
    }

    private function applyEditAttrs(DOMDocument $dom, array $patch)
    {
        $xpath = isset($patch['xpath']) ? (string) $patch['xpath'] : '';
        $tag = isset($patch['tag']) ? $patch['tag'] : null;
        $resolved = $this->resolveSingleElement($dom, $xpath, $tag);
        if (!$resolved['ok']) {
            return $resolved;
        }
        /** @var DOMElement $node */
        $node = $resolved['node'];

        if (isset($patch['originalAttrs']) && is_array($patch['originalAttrs'])) {
            $currentAttrs = $this->getCanonicalAttributes($node);
            $expectedAttrs = $this->normalizeAttrMap($patch['originalAttrs']);
            if ($currentAttrs !== $expectedAttrs) {
                return ['ok' => false, 'reason' => 'attrs_changed'];
            }
        }

        if (array_key_exists('originalXml', $patch) && $patch['originalXml'] !== null) {
            $currentCanonical = $this->canonicalInnerXml($node);
            $expectedCanonical = $this->canonicalFragment((string) $patch['originalXml']);
            if ($expectedCanonical === null || $currentCanonical !== $expectedCanonical) {
                return ['ok' => false, 'reason' => 'content_changed'];
            }
        }

        $newAttrs = (isset($patch['newAttrs']) && is_array($patch['newAttrs']))
            ? $this->normalizeAttrMap($patch['newAttrs'])
            : [];

        $this->replaceElementAttributes($node, $newAttrs);

        return ['ok' => true, 'reason' => null];
    }

    private function applyInsertElement(DOMDocument $dom, array $patch)
    {
        $parentXpath = isset($patch['parentXpath']) ? (string) $patch['parentXpath'] : '';
        $resolved = $this->resolveSingleElement($dom, $parentXpath, null);
        if (!$resolved['ok']) {
            return $resolved;
        }
        /** @var DOMElement $parent */
        $parent = $resolved['node'];

        $tag = trim(isset($patch['tag']) ? (string) $patch['tag'] : '');
        if (!$this->isValidQName($tag)) {
            return ['ok' => false, 'reason' => 'invalid_tag'];
        }

        $childElements = [];
        foreach ($parent->childNodes as $child) {
            if ($child instanceof DOMElement) {
                $childElements[] = $child;
            }
        }

        $position = isset($patch['position']) ? $patch['position'] : count($childElements);
        if (!is_numeric($position)) {
            return ['ok' => false, 'reason' => 'position_out_of_range'];
        }
        $pos = (int) $position;
        if ($pos < 0 || $pos > count($childElements)) {
            return ['ok' => false, 'reason' => 'position_out_of_range'];
        }

        $contentXml = isset($patch['contentXml']) ? (string) $patch['contentXml'] : '';
        $fragmentNodes = $this->parseXmlFragment($dom, $contentXml);
        if ($fragmentNodes === null) {
            return ['ok' => false, 'reason' => 'invalid_xml'];
        }

        $newEl = $this->createElementWithPrefix($dom, $tag);
        if (!$newEl) {
            return ['ok' => false, 'reason' => 'invalid_tag'];
        }

        if (isset($patch['attrs']) && is_array($patch['attrs'])) {
            $attrs = $this->normalizeAttrMap($patch['attrs']);
            foreach ($attrs as $attrName => $attrVal) {
                $this->setElementAttribute($newEl, $attrName, $attrVal);
            }
        }

        foreach ($fragmentNodes as $child) {
            $newEl->appendChild($child);
        }

        if ($pos < count($childElements)) {
            $parent->insertBefore($newEl, $childElements[$pos]);
        } else {
            $parent->appendChild($newEl);
        }

        return ['ok' => true, 'reason' => null];
    }

    private function applyDeleteElement(DOMDocument $dom, array $patch)
    {
        $xpath = isset($patch['xpath']) ? (string) $patch['xpath'] : '';
        $tag = isset($patch['tag']) ? $patch['tag'] : null;
        $resolved = $this->resolveSingleElement($dom, $xpath, $tag);
        if (!$resolved['ok']) {
            return $resolved;
        }
        /** @var DOMElement $node */
        $node = $resolved['node'];

        if (isset($patch['originalAttrs']) && is_array($patch['originalAttrs'])) {
            $currentAttrs = $this->getCanonicalAttributes($node);
            $expectedAttrs = $this->normalizeAttrMap($patch['originalAttrs']);
            if ($currentAttrs !== $expectedAttrs) {
                return ['ok' => false, 'reason' => 'attrs_changed'];
            }
        }

        if (array_key_exists('originalXml', $patch) && $patch['originalXml'] !== null) {
            $currentCanonical = $this->canonicalInnerXml($node);
            $expectedCanonical = $this->canonicalFragment((string) $patch['originalXml']);
            if ($expectedCanonical === null || $currentCanonical !== $expectedCanonical) {
                return ['ok' => false, 'reason' => 'content_changed'];
            }
        }

        if (!$node->parentNode) {
            return ['ok' => false, 'reason' => 'xpath_not_found'];
        }
        $node->parentNode->removeChild($node);

        return ['ok' => true, 'reason' => null];
    }

    private function resolveSingleElement(DOMDocument $dom, $xpathExpr, $expectedTag)
    {
        $xpathExpr = trim((string) $xpathExpr);
        if ($xpathExpr === '') {
            return ['ok' => false, 'reason' => 'xpath_not_found'];
        }

        $xpath = new DOMXPath($dom);
        foreach (self::$namespaces as $prefix => $uri) {
            if ($prefix !== 'xml') {
                $xpath->registerNamespace($prefix, $uri);
            }
        }

        $prev = libxml_use_internal_errors(true);
        $nodes = @$xpath->query($xpathExpr);
        libxml_clear_errors();
        libxml_use_internal_errors($prev);

        if ($nodes === false || $nodes->length === 0) {
            return ['ok' => false, 'reason' => 'xpath_not_found'];
        }
        if ($nodes->length > 1) {
            return ['ok' => false, 'reason' => 'multiple_nodes'];
        }

        $node = $nodes->item(0);
        if (!$node instanceof DOMElement) {
            return ['ok' => false, 'reason' => 'xpath_not_found'];
        }

        if ($expectedTag !== null && $expectedTag !== '' && $node->nodeName !== $expectedTag) {
            return ['ok' => false, 'reason' => 'tag_mismatch'];
        }

        return ['ok' => true, 'node' => $node];
    }

    private function createElementWithPrefix(DOMDocument $dom, $tag)
    {
        if (strpos($tag, ':') !== false) {
            $parts = explode(':', $tag, 2);
            $prefix = $parts[0];
            $local = $parts[1];
            if ($local === '' || !isset(self::$namespaces[$prefix])) {
                return null;
            }
            return $dom->createElementNS(self::$namespaces[$prefix], $tag);
        }
        return $dom->createElement($tag);
    }

    private function replaceElementAttributes(DOMElement $el, array $newAttrs)
    {
        $toRemove = [];
        if ($el->hasAttributes()) {
            foreach ($el->attributes as $attr) {
                if ($attr->nodeName === 'xmlns' || strpos($attr->nodeName, 'xmlns:') === 0) {
                    continue;
                }
                $toRemove[] = [
                    'name' => $attr->nodeName,
                    'local' => $attr->localName,
                    'ns' => $attr->namespaceURI,
                ];
            }
        }

        foreach ($toRemove as $info) {
            if (!empty($info['ns'])) {
                $el->removeAttributeNS($info['ns'], $info['local']);
            } else {
                $el->removeAttribute($info['name']);
            }
        }

        foreach ($newAttrs as $attrName => $attrVal) {
            $this->setElementAttribute($el, $attrName, $attrVal);
        }
    }

    private function setElementAttribute(DOMElement $el, $name, $value)
    {
        if ($name === '' || $name === 'xmlns' || strpos($name, 'xmlns:') === 0) {
            return;
        }
        if (strpos($name, ':') !== false) {
            $parts = explode(':', $name, 2);
            $prefix = $parts[0];
            $local = $parts[1];
            if ($local !== '' && isset(self::$namespaces[$prefix])) {
                $el->setAttributeNS(self::$namespaces[$prefix], $name, $value);
                return;
            }
        }
        $el->setAttribute($name, $value);
    }

    private function parseXmlFragment(DOMDocument $targetDom, $fragmentXml)
    {
        if ($fragmentXml === '') {
            return [];
        }

        $nsDecls = [];
        foreach (self::$namespaces as $prefix => $uri) {
            if ($prefix !== 'xml') {
                $nsDecls[] = sprintf('xmlns:%s="%s"', $prefix, $uri);
            }
        }
        $wrapped = '<__patch_root__ ' . implode(' ', $nsDecls) . '>' . $fragmentXml . '</__patch_root__>';

        $tmp = new DOMDocument('1.0', 'UTF-8');
        $tmp->preserveWhiteSpace = true;
        $prev = libxml_use_internal_errors(true);
        $loaded = $tmp->loadXML($wrapped, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        libxml_clear_errors();
        libxml_use_internal_errors($prev);

        if (!$loaded || !$tmp->documentElement) {
            return null;
        }

        $result = [];
        foreach ($tmp->documentElement->childNodes as $child) {
            $result[] = $targetDom->importNode($child, true);
        }
        return $result;
    }

    private function getCanonicalAttributes(DOMElement $el)
    {
        $attrs = [];
        if ($el->hasAttributes()) {
            foreach ($el->attributes as $attr) {
                $name = $attr->nodeName;
                if ($name === 'xmlns' || strpos($name, 'xmlns:') === 0) {
                    continue;
                }
                $attrs[$name] = (string) $attr->nodeValue;
            }
        }
        ksort($attrs);
        return $attrs;
    }

    private function normalizeAttrMap(array $attrs)
    {
        $normalized = [];
        foreach ($attrs as $k => $v) {
            $name = trim((string) $k);
            if ($name === '' || $name === 'xmlns' || strpos($name, 'xmlns:') === 0) {
                continue;
            }
            if ($v === null) {
                continue;
            }
            $normalized[$name] = (string) $v;
        }
        ksort($normalized);
        return $normalized;
    }

    private function canonicalInnerXml(DOMElement $el)
    {
        return trim($this->canonicalChildren($el));
    }

    private function canonicalFragment($fragmentXml)
    {
        if (trim((string) $fragmentXml) === '') {
            return '';
        }

        $nsDecls = [];
        foreach (self::$namespaces as $prefix => $uri) {
            if ($prefix !== 'xml') {
                $nsDecls[] = sprintf('xmlns:%s="%s"', $prefix, $uri);
            }
        }
        $wrapped = '<__patch_root__ ' . implode(' ', $nsDecls) . '>' . $fragmentXml . '</__patch_root__>';

        $tmp = new DOMDocument('1.0', 'UTF-8');
        $tmp->preserveWhiteSpace = true;
        $prev = libxml_use_internal_errors(true);
        $loaded = $tmp->loadXML($wrapped, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        libxml_clear_errors();
        libxml_use_internal_errors($prev);

        if (!$loaded || !$tmp->documentElement) {
            return null;
        }

        return trim($this->canonicalChildren($tmp->documentElement));
    }

    private function canonicalChildren(DOMNode $parent)
    {
        $parts = [];
        foreach ($parent->childNodes as $child) {
            if ($child->nodeType === XML_TEXT_NODE || $child->nodeType === XML_CDATA_SECTION_NODE) {
                $text = preg_replace('/\s+/u', ' ', (string) $child->nodeValue);
                if ($text === ' ' && $this->isInterElementWhitespace($child)) {
                    continue;
                }
                $parts[] = htmlspecialchars($text, ENT_XML1, 'UTF-8');
            } elseif ($child instanceof DOMElement) {
                $attrs = $this->getCanonicalAttributes($child);
                $attrStr = '';
                foreach ($attrs as $k => $v) {
                    $attrStr .= ' ' . $k . '="' . htmlspecialchars($v, ENT_XML1 | ENT_QUOTES, 'UTF-8') . '"';
                }
                $inner = $this->canonicalChildren($child);
                if ($inner === '') {
                    $parts[] = '<' . $child->nodeName . $attrStr . '/>';
                } else {
                    $parts[] = '<' . $child->nodeName . $attrStr . '>' . $inner . '</' . $child->nodeName . '>';
                }
            }
        }
        return implode('', $parts);
    }

    private function isInterElementWhitespace(DOMNode $textNode)
    {
        $prev = $textNode->previousSibling;
        $next = $textNode->nextSibling;
        $prevIsElemOrNone = ($prev === null || $prev instanceof DOMElement);
        $nextIsElemOrNone = ($next === null || $next instanceof DOMElement);
        if (!$prevIsElemOrNone || !$nextIsElemOrNone) {
            return false;
        }
        if ($prev instanceof DOMElement && $next instanceof DOMElement) {
            $inlineTags = ['bold', 'italic', 'underline', 'sup', 'sub', 'monospace', 'sc', 'xref', 'ext-link', 'uri', 'email', 'named-content', 'styled-content'];
            if (in_array($prev->nodeName, $inlineTags, true) || in_array($next->nodeName, $inlineTags, true)) {
                return false;
            }
        }
        return true;
    }

    private function isValidQName($name)
    {
        return (bool) preg_match('/^[A-Za-z_][A-Za-z0-9_.-]*(?::[A-Za-z_][A-Za-z0-9_.-]*)?$/', (string) $name);
    }
}
