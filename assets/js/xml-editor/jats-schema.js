/**
 * JATS 1.1 Journal Publishing DTD + SciELO SPS 1.9 structural & attribute catalog
 * for JATSWizard's visual XML editor.
 */
(function (global) {
    'use strict';

    const INLINE_WYSIWYG_TAGS = new Set([
        'bold', 'italic', 'underline', 'sup', 'sub', 'monospace', 'sc'
    ]);

    const INLINE_ELEMENT_TAGS = new Set([
        'ext-link', 'xref', 'uri', 'email'
    ]);

    const EMPTY_TAGS = new Set([
        'break', 'col', 'hr', 'page-count', 'fig-count', 'table-count',
        'equation-count', 'ref-count', 'word-count', 'graphic', 'inline-graphic'
    ]);

    const ATOMIC_TAGS = new Set([
        'mml:math', 'math'
    ]);

    const LANG_VALUES = ['es', 'en', 'pt', 'fr', 'de', 'it', 'ca', 'gl', 'eu', 'la'];

    const COMMON_ATTRS = {
        id: { type: 'text' },
        'xml:lang': { type: 'enum', values: LANG_VALUES, allowCustom: true },
        'content-type': { type: 'text' },
        'specific-use': { type: 'text' },
    };

    const BODY_BLOCK_CHILDREN = [
        'p', 'sec', 'fig', 'fig-group', 'table-wrap', 'table-wrap-group',
        'list', 'def-list', 'disp-quote', 'disp-formula', 'boxed-text',
        'supplementary-material', 'preformat', 'statement', 'verse-group'
    ];

    const MIXED_INLINE_CHILDREN = [
        'ext-link', 'xref', 'uri', 'email', 'inline-graphic', 'break', 'named-content'
    ];

    const ELEMENTS = {
        // ==================== FRONT ====================
        front: {
            children: ['journal-meta', 'article-meta', 'notes'],
            scieloChildren: ['journal-meta', 'article-meta'],
            attrs: {},
            mixed: false,
        },
        'journal-meta': {
            children: ['journal-id', 'journal-title-group', 'issn', 'publisher', 'notes'],
            attrs: { id: COMMON_ATTRS.id },
            mixed: false,
        },
        'journal-id': {
            children: [],
            attrs: {
                'journal-id-type': {
                    type: 'enum',
                    values: ['publisher-id', 'nlm-ta', 'iso-abbrev', 'hwp', 'pmc', 'pubmed', 'scielo', 'other'],
                    scieloValues: ['publisher-id', 'nlm-ta', 'scielo']
                },
                'content-type': COMMON_ATTRS['content-type'],
            },
            mixed: true,
        },
        'journal-title-group': {
            children: ['journal-title', 'journal-subtitle', 'trans-title-group', 'abbrev-journal-title'],
            attrs: { 'content-type': COMMON_ATTRS['content-type'] },
            mixed: false,
        },
        'journal-title': {
            children: [],
            attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'], 'content-type': COMMON_ATTRS['content-type'] },
            mixed: true,
        },
        'journal-subtitle': {
            children: [],
            attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: true,
        },
        'abbrev-journal-title': {
            children: [],
            attrs: {
                'abbrev-type': { type: 'enum', values: ['publisher', 'pubmed', 'nlm-ta', 'iso', 'medline'] },
                'xml:lang': COMMON_ATTRS['xml:lang'],
            },
            mixed: true,
        },
        issn: {
            children: [],
            attrs: {
                'pub-type': { type: 'enum', values: ['ppub', 'epub'] },
                'publication-format': { type: 'enum', values: ['print', 'electronic'] },
            },
            mixed: true,
        },
        publisher: {
            children: ['publisher-name', 'publisher-loc'],
            attrs: { id: COMMON_ATTRS.id },
            mixed: false,
        },
        'publisher-name': {
            children: [],
            attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: true,
        },
        'publisher-loc': {
            children: [],
            attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: true,
        },
        'article-meta': {
            children: [
                'article-id', 'article-categories', 'title-group', 'contrib-group',
                'aff', 'author-notes', 'pub-date', 'volume', 'issue', 'fpage', 'lpage',
                'elocation-id', 'history', 'permissions', 'self-uri', 'abstract',
                'trans-abstract', 'kwd-group', 'funding-group', 'counts', 'custom-meta-group'
            ],
            attrs: {},
            mixed: false,
        },
        'article-id': {
            children: [],
            attrs: {
                'pub-id-type': {
                    type: 'enum',
                    values: ['doi', 'publisher-id', 'pmid', 'pmcid', 'art-access-id', 'manuscript', 'other'],
                    scieloValues: ['publisher-id', 'doi', 'other']
                },
                'specific-use': { type: 'enum', values: ['scielo-v1', 'scielo-v2', 'scielo-v3', 'previous-pid'], allowCustom: true },
            },
            mixed: true,
        },
        'article-categories': {
            children: ['subj-group', 'series-title'],
            attrs: {},
            mixed: false,
        },
        'subj-group': {
            children: ['subject', 'subj-group'],
            attrs: {
                'subj-group-type': { type: 'enum', values: ['heading', 'Discipline', 'Type of Article', 'other'], allowCustom: true },
                'xml:lang': COMMON_ATTRS['xml:lang'],
            },
            mixed: false,
        },
        subject: {
            children: [],
            attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'], 'content-type': COMMON_ATTRS['content-type'] },
            mixed: true,
        },
        'title-group': {
            children: ['article-title', 'subtitle', 'trans-title-group', 'alt-title', 'fn-group'],
            attrs: {},
            mixed: false,
        },
        'article-title': {
            children: MIXED_INLINE_CHILDREN,
            attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'], 'content-type': COMMON_ATTRS['content-type'] },
            mixed: true,
        },
        subtitle: {
            children: MIXED_INLINE_CHILDREN,
            attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: true,
        },
        'trans-title-group': {
            children: ['trans-title', 'trans-subtitle'],
            attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'], id: COMMON_ATTRS.id },
            mixed: false,
        },
        'trans-title': {
            children: MIXED_INLINE_CHILDREN,
            attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: true,
        },
        'trans-subtitle': {
            children: MIXED_INLINE_CHILDREN,
            attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: true,
        },
        'alt-title': {
            children: [],
            attrs: { 'alt-title-type': { type: 'enum', values: ['running-head', 'short', 'other'], allowCustom: true }, 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: true,
        },
        'contrib-group': {
            children: ['contrib', 'aff', 'role', 'xref'],
            attrs: { 'content-type': COMMON_ATTRS['content-type'], id: COMMON_ATTRS.id },
            mixed: false,
        },
        contrib: {
            children: ['contrib-id', 'name', 'collab', 'email', 'role', 'xref', 'bio', 'aff'],
            attrs: {
                'contrib-type': { type: 'enum', values: ['author', 'editor', 'translator', 'reviewer', 'compiler', 'other'] },
                corresp: { type: 'enum', values: ['yes', 'no'] },
                'equal-contrib': { type: 'enum', values: ['yes', 'no'] },
                id: COMMON_ATTRS.id,
            },
            mixed: false,
        },
        'contrib-id': {
            children: [],
            attrs: {
                'contrib-id-type': { type: 'enum', values: ['orcid', 'lattes', 'researcherid', 'scopus', 'other'] },
                authenticated: { type: 'enum', values: ['true', 'false'] },
            },
            mixed: true,
        },
        name: {
            children: ['surname', 'given-names', 'prefix', 'suffix'],
            attrs: {
                'name-style': { type: 'enum', values: ['western', 'eastern', 'islensk', 'given-only'] },
                'content-type': COMMON_ATTRS['content-type'],
            },
            mixed: false,
        },
        surname: { children: [], attrs: {}, mixed: true },
        'given-names': { children: [], attrs: {}, mixed: true },
        prefix: { children: [], attrs: {}, mixed: true },
        suffix: { children: [], attrs: {}, mixed: true },
        collab: { children: ['named-content', 'xref', 'ext-link'], attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] }, mixed: true },
        role: { children: [], attrs: { 'content-type': COMMON_ATTRS['content-type'], 'xml:lang': COMMON_ATTRS['xml:lang'] }, mixed: true },
        email: { children: [], attrs: { 'xlink:href': { type: 'text' }, 'content-type': COMMON_ATTRS['content-type'] }, mixed: true },
        aff: {
            children: ['label', 'institution', 'addr-line', 'country', 'email', 'ext-link', 'uri'],
            attrs: { id: COMMON_ATTRS.id, 'xml:lang': COMMON_ATTRS['xml:lang'], 'content-type': COMMON_ATTRS['content-type'] },
            mixed: false,
        },
        institution: {
            children: [],
            attrs: {
                'content-type': { type: 'enum', values: ['original', 'orgname', 'orgdiv1', 'orgdiv2', 'orgdiv3'], allowCustom: true },
                'xml:lang': COMMON_ATTRS['xml:lang'],
            },
            mixed: true,
        },
        'addr-line': {
            children: ['named-content', 'city', 'state', 'postal-code'],
            attrs: { 'content-type': COMMON_ATTRS['content-type'] },
            mixed: true,
        },
        'named-content': {
            children: MIXED_INLINE_CHILDREN,
            attrs: {
                'content-type': { type: 'enum', values: ['city', 'state', 'zipcode', 'other'], allowCustom: true },
                'xml:lang': COMMON_ATTRS['xml:lang'],
            },
            mixed: true,
        },
        country: {
            children: [],
            attrs: { country: { type: 'text' }, 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: true,
        },
        'author-notes': {
            children: ['corresp', 'fn', 'p'],
            attrs: { id: COMMON_ATTRS.id },
            mixed: false,
        },
        corresp: {
            children: ['label', 'email', 'ext-link', 'uri'],
            attrs: { id: COMMON_ATTRS.id, 'content-type': COMMON_ATTRS['content-type'] },
            mixed: true,
        },
        'pub-date': {
            children: ['day', 'month', 'season', 'year'],
            attrs: {
                'pub-type': { type: 'enum', values: ['epub', 'ppub', 'epub-ppub', 'collection', 'pmc-release'] },
                'date-type': { type: 'enum', values: ['pub', 'collection', 'epub', 'ppub'] },
                'publication-format': { type: 'enum', values: ['electronic', 'print'] },
                'iso-8601-date': { type: 'text' },
            },
            mixed: false,
        },
        day: { children: [], attrs: {}, mixed: true },
        month: { children: [], attrs: {}, mixed: true },
        year: { children: [], attrs: { 'iso-8601-date': { type: 'text' } }, mixed: true },
        season: { children: [], attrs: {}, mixed: true },
        volume: { children: [], attrs: { 'content-type': COMMON_ATTRS['content-type'] }, mixed: true },
        issue: { children: [], attrs: { 'content-type': COMMON_ATTRS['content-type'] }, mixed: true },
        fpage: { children: [], attrs: { seq: { type: 'text' } }, mixed: true },
        lpage: { children: [], attrs: {}, mixed: true },
        'elocation-id': { children: [], attrs: { seq: { type: 'text' } }, mixed: true },
        history: {
            children: ['date'],
            attrs: {},
            mixed: false,
        },
        date: {
            children: ['day', 'month', 'year', 'season'],
            attrs: {
                'date-type': { type: 'enum', values: ['received', 'rev-recd', 'accepted', 'corrected', 'retracted', 'pub'] },
                'iso-8601-date': { type: 'text' },
            },
            mixed: false,
        },
        permissions: {
            children: ['copyright-statement', 'copyright-year', 'copyright-holder', 'license'],
            attrs: {},
            mixed: false,
        },
        'copyright-statement': { children: MIXED_INLINE_CHILDREN, attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] }, mixed: true },
        'copyright-year': { children: [], attrs: {}, mixed: true },
        'copyright-holder': { children: [], attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] }, mixed: true },
        license: {
            children: ['license-p'],
            attrs: {
                'license-type': { type: 'enum', values: ['open-access', 'cc-by', 'cc-by-nc', 'cc-by-nc-nd', 'cc-by-nc-sa', 'other'], allowCustom: true },
                'xlink:href': { type: 'text' },
                'xml:lang': COMMON_ATTRS['xml:lang'],
            },
            mixed: false,
        },
        'license-p': { children: MIXED_INLINE_CHILDREN, attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] }, mixed: true },
        'self-uri': {
            children: [],
            attrs: {
                'xlink:href': { type: 'text' },
                'content-type': { type: 'enum', values: ['pdf', 'html', 'xml', 'epub', 'cover'], allowCustom: true },
                'xml:lang': COMMON_ATTRS['xml:lang'],
            },
            mixed: true,
        },
        abstract: {
            children: ['title', 'p', 'sec'],
            attrs: {
                'abstract-type': { type: 'enum', values: ['summary', 'short', 'executive-summary', 'key-points', 'graphical', 'editor', 'other'], allowCustom: true },
                'xml:lang': COMMON_ATTRS['xml:lang'],
                id: COMMON_ATTRS.id,
            },
            mixed: false,
        },
        'trans-abstract': {
            children: ['title', 'p', 'sec'],
            attrs: {
                'xml:lang': COMMON_ATTRS['xml:lang'],
                'abstract-type': { type: 'enum', values: ['summary', 'short', 'other'], allowCustom: true },
                id: COMMON_ATTRS.id,
            },
            mixed: false,
        },
        'kwd-group': {
            children: ['title', 'kwd'],
            attrs: {
                'xml:lang': COMMON_ATTRS['xml:lang'],
                'kwd-group-type': { type: 'enum', values: ['author', 'MESH', 'JEL', 'other'], allowCustom: true },
                id: COMMON_ATTRS.id,
            },
            mixed: false,
        },
        kwd: { children: MIXED_INLINE_CHILDREN, attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] }, mixed: true },
        'funding-group': {
            children: ['award-group', 'funding-statement'],
            attrs: { id: COMMON_ATTRS.id },
            mixed: false,
        },
        'award-group': {
            children: ['funding-source', 'award-id', 'principal-award-recipient'],
            attrs: { id: COMMON_ATTRS.id, 'award-type': { type: 'text' } },
            mixed: false,
        },
        'funding-source': { children: [], attrs: { country: { type: 'text' }, 'xml:lang': COMMON_ATTRS['xml:lang'] }, mixed: true },
        'award-id': { children: [], attrs: {}, mixed: true },
        'funding-statement': { children: MIXED_INLINE_CHILDREN, attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] }, mixed: true },
        counts: {
            children: ['fig-count', 'table-count', 'equation-count', 'ref-count', 'page-count', 'word-count'],
            attrs: {},
            mixed: false,
        },
        'fig-count': { children: [], attrs: { count: { type: 'text' } }, mixed: false, empty: true },
        'table-count': { children: [], attrs: { count: { type: 'text' } }, mixed: false, empty: true },
        'equation-count': { children: [], attrs: { count: { type: 'text' } }, mixed: false, empty: true },
        'ref-count': { children: [], attrs: { count: { type: 'text' } }, mixed: false, empty: true },
        'page-count': { children: [], attrs: { count: { type: 'text' } }, mixed: false, empty: true },
        'word-count': { children: [], attrs: { count: { type: 'text' } }, mixed: false, empty: true },
        'custom-meta-group': { children: ['custom-meta'], attrs: {}, mixed: false },
        'custom-meta': { children: ['meta-name', 'meta-value'], attrs: { id: COMMON_ATTRS.id }, mixed: false },
        'meta-name': { children: [], attrs: {}, mixed: true },
        'meta-value': { children: [], attrs: {}, mixed: true },

        // ==================== BODY ====================
        body: {
            children: BODY_BLOCK_CHILDREN,
            attrs: { 'specific-use': COMMON_ATTRS['specific-use'] },
            mixed: false,
        },
        sec: {
            children: ['label', 'title', ...BODY_BLOCK_CHILDREN],
            attrs: {
                id: COMMON_ATTRS.id,
                'sec-type': {
                    type: 'enum',
                    values: ['intro', 'methods', 'materials', 'results', 'discussion', 'conclusions', 'cases', 'subjects', 'supplementary-material', 'other'],
                    allowCustom: true,
                },
                'xml:lang': COMMON_ATTRS['xml:lang'],
                'specific-use': COMMON_ATTRS['specific-use'],
            },
            mixed: false,
        },
        title: {
            children: MIXED_INLINE_CHILDREN,
            attrs: { 'content-type': COMMON_ATTRS['content-type'], 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: true,
        },
        label: {
            children: [],
            attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: true,
        },
        p: {
            children: [...MIXED_INLINE_CHILDREN, 'list', 'disp-quote', 'disp-formula', 'fig', 'table-wrap'],
            attrs: {
                id: COMMON_ATTRS.id,
                'content-type': COMMON_ATTRS['content-type'],
                'specific-use': COMMON_ATTRS['specific-use'],
                'xml:lang': COMMON_ATTRS['xml:lang'],
            },
            mixed: true,
        },
        'disp-quote': {
            children: ['p', 'attrib', 'list'],
            attrs: {
                id: COMMON_ATTRS.id,
                'content-type': COMMON_ATTRS['content-type'],
                'xml:lang': COMMON_ATTRS['xml:lang'],
            },
            mixed: false,
        },
        list: {
            children: ['label', 'title', 'list-item'],
            attrs: {
                id: COMMON_ATTRS.id,
                'list-type': { type: 'enum', values: ['bullet', 'order', 'alpha-lower', 'alpha-upper', 'roman-lower', 'roman-upper', 'simple'] },
                'prefix-word': { type: 'text' },
            },
            mixed: false,
        },
        'list-item': {
            children: ['label', 'p', 'list'],
            attrs: { id: COMMON_ATTRS.id },
            mixed: false,
        },
        'def-list': {
            children: ['label', 'title', 'def-item'],
            attrs: { id: COMMON_ATTRS.id, 'list-content': { type: 'text' } },
            mixed: false,
        },
        'def-item': {
            children: ['term', 'def'],
            attrs: { id: COMMON_ATTRS.id },
            mixed: false,
        },
        term: { children: MIXED_INLINE_CHILDREN, attrs: { id: COMMON_ATTRS.id }, mixed: true },
        def: { children: ['p'], attrs: { id: COMMON_ATTRS.id }, mixed: false },
        fig: {
            children: ['label', 'caption', 'graphic', 'attrib', 'permissions', 'p'],
            attrs: {
                id: COMMON_ATTRS.id,
                position: { type: 'enum', values: ['float', 'anchor', 'margin', 'background'] },
                orientation: { type: 'enum', values: ['portrait', 'landscape'] },
                'fig-type': { type: 'enum', values: ['figure', 'chart', 'diagram', 'map', 'plate', 'scheme', 'other'], allowCustom: true },
                'xml:lang': COMMON_ATTRS['xml:lang'],
                'specific-use': COMMON_ATTRS['specific-use'],
            },
            mixed: false,
        },
        'fig-group': {
            children: ['label', 'caption', 'fig'],
            attrs: { id: COMMON_ATTRS.id, position: { type: 'enum', values: ['float', 'anchor'] }, orientation: { type: 'enum', values: ['portrait', 'landscape'] } },
            mixed: false,
        },
        caption: {
            children: ['title', 'p'],
            attrs: { id: COMMON_ATTRS.id, 'xml:lang': COMMON_ATTRS['xml:lang'], 'content-type': COMMON_ATTRS['content-type'] },
            mixed: false,
        },
        graphic: {
            children: [],
            attrs: {
                'xlink:href': { type: 'text' },
                'xlink:type': { type: 'enum', values: ['simple'] },
                mimetype: { type: 'enum', values: ['image', 'application'], allowCustom: true },
                'mime-subtype': { type: 'enum', values: ['png', 'jpeg', 'jpg', 'tiff', 'svg+xml', 'gif', 'webp'], allowCustom: true },
                position: { type: 'enum', values: ['anchor', 'float', 'margin'] },
                orientation: { type: 'enum', values: ['portrait', 'landscape'] },
                'specific-use': COMMON_ATTRS['specific-use'],
            },
            mixed: false,
            empty: true,
        },
        'inline-graphic': {
            children: [],
            attrs: {
                'xlink:href': { type: 'text' },
                mimetype: { type: 'text' },
                'mime-subtype': { type: 'text' },
            },
            mixed: false,
            empty: true,
        },
        attrib: { children: MIXED_INLINE_CHILDREN, attrs: { id: COMMON_ATTRS.id, 'xml:lang': COMMON_ATTRS['xml:lang'] }, mixed: true },
        'table-wrap': {
            children: ['label', 'caption', 'table', 'graphic', 'table-wrap-foot', 'attrib', 'permissions'],
            attrs: {
                id: COMMON_ATTRS.id,
                position: { type: 'enum', values: ['float', 'anchor', 'margin'] },
                orientation: { type: 'enum', values: ['portrait', 'landscape'] },
                'content-type': COMMON_ATTRS['content-type'],
                'specific-use': COMMON_ATTRS['specific-use'],
                'xml:lang': COMMON_ATTRS['xml:lang'],
            },
            mixed: false,
        },
        'table-wrap-group': {
            children: ['label', 'caption', 'table-wrap'],
            attrs: { id: COMMON_ATTRS.id, position: { type: 'enum', values: ['float', 'anchor'] }, orientation: { type: 'enum', values: ['portrait', 'landscape'] } },
            mixed: false,
        },
        'table-wrap-foot': {
            children: ['title', 'p', 'fn-group', 'fn', 'attrib'],
            attrs: { id: COMMON_ATTRS.id },
            mixed: false,
        },
        table: {
            children: ['colgroup', 'thead', 'tbody', 'tfoot', 'tr'],
            attrs: {
                id: COMMON_ATTRS.id,
                frame: { type: 'enum', values: ['hsides', 'box', 'border', 'void', 'above', 'below', 'lhs', 'rhs', 'vsides'] },
                rules: { type: 'enum', values: ['groups', 'rows', 'cols', 'all', 'none'] },
                border: { type: 'text' },
                cellpadding: { type: 'text' },
                cellspacing: { type: 'text' },
                width: { type: 'text' },
                style: { type: 'text' },
                'content-type': COMMON_ATTRS['content-type'],
            },
            mixed: false,
        },
        colgroup: { children: ['col'], attrs: { span: { type: 'text' }, align: { type: 'enum', values: ['left', 'center', 'right', 'justify'] } }, mixed: false },
        col: { children: [], attrs: { span: { type: 'text' }, width: { type: 'text' }, align: { type: 'enum', values: ['left', 'center', 'right', 'justify'] }, style: { type: 'text' } }, mixed: false, empty: true },
        thead: { children: ['tr'], attrs: { align: { type: 'enum', values: ['left', 'center', 'right', 'justify'] }, valign: { type: 'enum', values: ['top', 'middle', 'bottom'] } }, mixed: false },
        tbody: { children: ['tr'], attrs: { align: { type: 'enum', values: ['left', 'center', 'right', 'justify'] }, valign: { type: 'enum', values: ['top', 'middle', 'bottom'] } }, mixed: false },
        tfoot: { children: ['tr'], attrs: { align: { type: 'enum', values: ['left', 'center', 'right', 'justify'] }, valign: { type: 'enum', values: ['top', 'middle', 'bottom'] } }, mixed: false },
        tr: {
            children: ['th', 'td'],
            attrs: {
                align: { type: 'enum', values: ['left', 'center', 'right', 'justify'] },
                valign: { type: 'enum', values: ['top', 'middle', 'bottom'] },
                style: { type: 'text' },
            },
            mixed: false,
        },
        th: {
            children: [...MIXED_INLINE_CHILDREN, 'p', 'list'],
            attrs: {
                colspan: { type: 'text' },
                rowspan: { type: 'text' },
                align: { type: 'enum', values: ['left', 'center', 'right', 'justify'] },
                valign: { type: 'enum', values: ['top', 'middle', 'bottom'] },
                scope: { type: 'enum', values: ['col', 'row', 'colgroup', 'rowgroup'] },
                style: { type: 'text' },
                'content-type': COMMON_ATTRS['content-type'],
            },
            mixed: true,
        },
        td: {
            children: [...MIXED_INLINE_CHILDREN, 'p', 'list'],
            attrs: {
                colspan: { type: 'text' },
                rowspan: { type: 'text' },
                align: { type: 'enum', values: ['left', 'center', 'right', 'justify'] },
                valign: { type: 'enum', values: ['top', 'middle', 'bottom'] },
                style: { type: 'text' },
                'content-type': COMMON_ATTRS['content-type'],
            },
            mixed: true,
        },
        'disp-formula': {
            children: ['label', 'graphic', 'tex-math'],
            attrs: { id: COMMON_ATTRS.id, 'content-type': COMMON_ATTRS['content-type'] },
            mixed: true,
        },
        'inline-formula': {
            children: ['inline-graphic', 'tex-math'],
            attrs: { id: COMMON_ATTRS.id },
            mixed: true,
        },
        'boxed-text': {
            children: ['label', 'caption', 'title', 'p', 'sec', 'list', 'attrib'],
            attrs: { id: COMMON_ATTRS.id, position: { type: 'enum', values: ['float', 'anchor', 'margin'] }, 'content-type': COMMON_ATTRS['content-type'] },
            mixed: false,
        },
        'supplementary-material': {
            children: ['label', 'caption', 'p', 'ext-link'],
            attrs: { id: COMMON_ATTRS.id, 'xlink:href': { type: 'text' }, mimetype: { type: 'text' }, 'mime-subtype': { type: 'text' } },
            mixed: false,
        },
        preformat: {
            children: [],
            attrs: { id: COMMON_ATTRS.id, 'preformat-type': { type: 'text' }, 'xml:space': { type: 'enum', values: ['preserve', 'default'] } },
            mixed: true,
        },
        statement: {
            children: ['label', 'title', 'p'],
            attrs: { id: COMMON_ATTRS.id, 'content-type': COMMON_ATTRS['content-type'] },
            mixed: false,
        },
        'verse-group': {
            children: ['title', 'verse-line', 'attrib'],
            attrs: { id: COMMON_ATTRS.id },
            mixed: false,
        },
        'verse-line': { children: MIXED_INLINE_CHILDREN, attrs: {}, mixed: true },
        'ext-link': {
            children: [],
            attrs: {
                'ext-link-type': { type: 'enum', values: ['uri', 'doi', 'email', 'ftp', 'pmid', 'pmcid', 'other'] },
                'xlink:href': { type: 'text' },
                'xlink:type': { type: 'enum', values: ['simple'] },
                'specific-use': COMMON_ATTRS['specific-use'],
            },
            mixed: true,
        },
        xref: {
            children: [],
            attrs: {
                'ref-type': {
                    type: 'enum',
                    values: ['bibr', 'fig', 'table', 'sec', 'app', 'fn', 'table-fn', 'aff', 'corresp', 'disp-formula', 'boxed-text', 'supplementary-material', 'other'],
                },
                rid: { type: 'text' },
                'specific-use': COMMON_ATTRS['specific-use'],
            },
            mixed: true,
        },
        uri: {
            children: [],
            attrs: { 'xlink:href': { type: 'text' }, 'content-type': COMMON_ATTRS['content-type'] },
            mixed: true,
        },
        break: { children: [], attrs: {}, mixed: false, empty: true },
        'mml:math': {
            children: [],
            attrs: { id: COMMON_ATTRS.id, display: { type: 'enum', values: ['inline', 'block'] } },
            mixed: false,
            atomic: true,
        },
        math: {
            children: [],
            attrs: { id: COMMON_ATTRS.id, display: { type: 'enum', values: ['inline', 'block'] } },
            mixed: false,
            atomic: true,
        },

        // ==================== BACK ====================
        back: {
            children: ['ack', 'app-group', 'fn-group', 'notes', 'ref-list', 'glossary', 'sec'],
            attrs: {},
            mixed: false,
        },
        ack: {
            children: ['title', 'p', 'sec'],
            attrs: { id: COMMON_ATTRS.id, 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: false,
        },
        'app-group': {
            children: ['title', 'app'],
            attrs: { id: COMMON_ATTRS.id, 'content-type': COMMON_ATTRS['content-type'] },
            mixed: false,
        },
        app: {
            children: ['label', 'title', ...BODY_BLOCK_CHILDREN],
            attrs: { id: COMMON_ATTRS.id, 'xml:lang': COMMON_ATTRS['xml:lang'], 'content-type': COMMON_ATTRS['content-type'] },
            mixed: false,
        },
        'fn-group': {
            children: ['label', 'title', 'fn'],
            attrs: { id: COMMON_ATTRS.id, 'content-type': COMMON_ATTRS['content-type'] },
            mixed: false,
        },
        fn: {
            children: ['label', 'p'],
            attrs: {
                id: COMMON_ATTRS.id,
                'fn-type': {
                    type: 'enum',
                    values: ['other', 'conflict', 'con', 'corresp', 'current-aff', 'deceased', 'edited-by', 'equal', 'financial-disclosure', 'presented-at', 'presented-by', 'previously-at', 'study-group-members', 'supplementary-material', 'supported-by'],
                },
                'xml:lang': COMMON_ATTRS['xml:lang'],
            },
            mixed: false,
        },
        notes: {
            children: ['title', 'p', 'sec', 'fn-group'],
            attrs: { id: COMMON_ATTRS.id, 'notes-type': { type: 'text' }, 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: false,
        },
        glossary: {
            children: ['title', 'def-list', 'p'],
            attrs: { id: COMMON_ATTRS.id },
            mixed: false,
        },
        'ref-list': {
            children: ['label', 'title', 'ref'],
            attrs: { id: COMMON_ATTRS.id, 'content-type': COMMON_ATTRS['content-type'], 'xml:lang': COMMON_ATTRS['xml:lang'] },
            mixed: false,
        },
        ref: {
            children: ['label', 'mixed-citation', 'element-citation', 'note'],
            scieloChildren: ['label', 'mixed-citation', 'element-citation'],
            attrs: { id: COMMON_ATTRS.id, 'content-type': COMMON_ATTRS['content-type'] },
            mixed: false,
        },
        'mixed-citation': {
            children: MIXED_INLINE_CHILDREN,
            attrs: {
                'publication-type': { type: 'enum', values: ['journal', 'book', 'confproc', 'thesis', 'webpage', 'report', 'patent', 'data', 'other'] },
                'xml:lang': COMMON_ATTRS['xml:lang'],
            },
            mixed: true,
        },
        'element-citation': {
            children: [
                'person-group', 'article-title', 'chapter-title', 'source', 'year',
                'month', 'day', 'volume', 'issue', 'fpage', 'lpage', 'elocation-id',
                'edition', 'publisher-loc', 'publisher-name', 'conf-name', 'conf-date',
                'conf-loc', 'pub-id', 'ext-link', 'uri', 'date-in-citation', 'comment', 'size'
            ],
            attrs: {
                'publication-type': { type: 'enum', values: ['journal', 'book', 'confproc', 'thesis', 'webpage', 'report', 'patent', 'data', 'other'] },
                'xml:lang': COMMON_ATTRS['xml:lang'],
            },
            mixed: false,
        },
        'person-group': {
            children: ['name', 'collab', 'etal'],
            attrs: {
                'person-group-type': { type: 'enum', values: ['author', 'editor', 'translator', 'compiler', 'director', 'organizer', 'allauthors'] },
            },
            mixed: false,
        },
        etal: { children: [], attrs: {}, mixed: false, empty: true },
        source: { children: [], attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] }, mixed: true },
        'chapter-title': { children: [], attrs: { 'xml:lang': COMMON_ATTRS['xml:lang'] }, mixed: true },
        edition: { children: [], attrs: {}, mixed: true },
        'conf-name': { children: [], attrs: {}, mixed: true },
        'conf-date': { children: [], attrs: {}, mixed: true },
        'conf-loc': { children: [], attrs: {}, mixed: true },
        'date-in-citation': {
            children: [],
            attrs: { 'content-type': { type: 'enum', values: ['access-date', 'update-date', 'copyright'], allowCustom: true } },
            mixed: true,
        },
        'pub-id': {
            children: [],
            attrs: {
                'pub-id-type': { type: 'enum', values: ['doi', 'pmid', 'pmcid', 'isbn', 'issn', 'arxiv', 'other'] },
            },
            mixed: true,
        },
        comment: { children: MIXED_INLINE_CHILDREN, attrs: { 'content-type': COMMON_ATTRS['content-type'] }, mixed: true },
        size: { children: [], attrs: { units: { type: 'enum', values: ['pages', 'kb', 'mb', 'other'], allowCustom: true } }, mixed: true },
        note: { children: ['p'], attrs: { id: COMMON_ATTRS.id }, mixed: false },
    };

    const JatsXmlSchema = {
        INLINE_WYSIWYG_TAGS,
        INLINE_ELEMENT_TAGS,
        EMPTY_TAGS,
        ATOMIC_TAGS,
        ELEMENTS,

        isInlineWysiwygTag(tag) {
            return INLINE_WYSIWYG_TAGS.has(String(tag || '').toLowerCase());
        },

        isInlineElementTag(tag) {
            return INLINE_ELEMENT_TAGS.has(String(tag || '').toLowerCase());
        },

        isEmptyTag(tag) {
            const key = String(tag || '').toLowerCase();
            if (EMPTY_TAGS.has(key)) return true;
            const def = ELEMENTS[key];
            return !!(def && def.empty);
        },

        isAtomicTag(tag) {
            const key = String(tag || '').toLowerCase();
            if (ATOMIC_TAGS.has(key)) return true;
            const def = ELEMENTS[key];
            return !!(def && def.atomic);
        },

        getAllowedChildren(parentTag, scieloEnabled) {
            const key = String(parentTag || '').toLowerCase();
            const def = ELEMENTS[key];
            if (!def) return [];
            const list = (scieloEnabled && Array.isArray(def.scieloChildren))
                ? def.scieloChildren
                : (Array.isArray(def.children) ? def.children : []);
            return list.slice();
        },

        getAllowedAttributes(tag, scieloEnabled) {
            const key = String(tag || '').toLowerCase();
            const def = ELEMENTS[key];
            const raw = (def && def.attrs) ? def.attrs : { id: COMMON_ATTRS.id, 'content-type': COMMON_ATTRS['content-type'] };
            const out = {};
            Object.keys(raw).forEach((attrName) => {
                const spec = raw[attrName];
                if (!spec) return;
                const copy = {
                    type: spec.type || 'text',
                    allowCustom: !!spec.allowCustom,
                };
                if (spec.type === 'enum') {
                    copy.values = (scieloEnabled && Array.isArray(spec.scieloValues))
                        ? spec.scieloValues.slice()
                        : (Array.isArray(spec.values) ? spec.values.slice() : []);
                }
                out[attrName] = copy;
            });
            return out;
        },

        getAttributeSpec(tag, attrName, scieloEnabled) {
            const all = this.getAllowedAttributes(tag, scieloEnabled);
            return all[attrName] || { type: 'text', allowCustom: true };
        },

        isMixedContentTag(tag) {
            const key = String(tag || '').toLowerCase();
            const def = ELEMENTS[key];
            return !!(def && def.mixed);
        },

        /**
         * Determines whether a DOM XML element should be editable inline as text/WYSIWYG.
         */
        canEditInlineText(xmlEl) {
            if (!xmlEl || xmlEl.nodeType !== 1) return false;
            const tag = xmlEl.nodeName.toLowerCase();
            if (this.isEmptyTag(tag) || this.isAtomicTag(tag)) return false;
            if (tag === 'table' || tag === 'thead' || tag === 'tbody' || tag === 'tfoot' || tag === 'tr') return false;

            const childEls = Array.from(xmlEl.children || []);
            if (childEls.length === 0) {
                // Leaf element: editable if schema marks it mixed OR if it has text content OR unknown leaf tag
                const def = ELEMENTS[tag];
                if (!def) return true;
                return !!def.mixed;
            }
            // If every child element is inline (WYSIWYG formatting or inline element box), treat as inline mixed content!
            const allInline = childEls.every((ch) => {
                const ct = ch.nodeName.toLowerCase();
                return this.isInlineWysiwygTag(ct) || this.isInlineElementTag(ct) || ct === 'break' || ct === 'inline-graphic' || ct === 'named-content' || this.isAtomicTag(ct);
            });
            return allInline && (this.isMixedContentTag(tag) || !ELEMENTS[tag]);
        },
    };

    global.JatsXmlSchema = JatsXmlSchema;
})(window);
