import { cleanUrl, escape } from './helpers.js';
require('./fontawesome.js');

var main = {
    localFiles: null,
    localRootName: "",
    localObjectUrls: new Map(),
    currentPagePath: "index.md",

    isLocalFileMode: function() {
        return window.location.protocol === "file:";
    },

    normalizePath: function(rawPath) {
        if (!rawPath) {
            return "";
        }
        let cleaned = rawPath.split("#")[0].split("?")[0].replace(/\\/g, "/");
        try {
            cleaned = decodeURIComponent(cleaned);
        } catch (e) {
            // Keep original path if percent-encoding is malformed
        }
        const parts = cleaned.split("/");
        const resolved = [];
        for (const part of parts) {
            if (!part || part === ".") {
                continue;
            }
            if (part === "..") {
                resolved.pop();
            } else {
                resolved.push(part);
            }
        }
        return resolved.join("/");
    },

    resolveRelativePath: function(href, fromPagePath) {
        if (!href) {
            return "";
        }
        if (href.startsWith("/")) {
            return main.normalizePath(href);
        }
        const baseDir = (fromPagePath || "").includes("/")
            ? fromPagePath.slice(0, fromPagePath.lastIndexOf("/") + 1)
            : "";
        return main.normalizePath(baseDir + href);
    },

    isExternalUrl: function(href) {
        if (!href) {
            return false;
        }
        if (href.startsWith("#")) {
            return false;
        }
        if (href.startsWith("//")) {
            return true;
        }
        if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(href)) {
            if (main.isLocalFileMode()) {
                return true;
            }
            try {
                const url = new URL(href, window.location.href);
                return url.origin !== window.location.origin;
            } catch (e) {
                return true;
            }
        }
        return false;
    },

    clearLocalFiles: function() {
        main.localObjectUrls.forEach(objectUrl => {
            URL.revokeObjectURL(objectUrl);
        });
        main.localObjectUrls.clear();
        main.localFiles = null;
        main.localRootName = "";
    },

    getLocalFile: function(relPath) {
        if (!main.localFiles) {
            return null;
        }
        const normalized = main.normalizePath(relPath);
        if (main.localFiles.has(normalized)) {
            return main.localFiles.get(normalized);
        }
        const lower = normalized.toLowerCase();
        for (const [key, file] of main.localFiles.entries()) {
            if (key.toLowerCase() === lower) {
                return file;
            }
        }
        return null;
    },

    getLocalObjectUrl: function(relPath) {
        const normalized = main.normalizePath(relPath);
        if (main.localObjectUrls.has(normalized)) {
            return main.localObjectUrls.get(normalized);
        }
        const file = main.getLocalFile(normalized);
        if (!file) {
            return null;
        }
        const objectUrl = URL.createObjectURL(file);
        main.localObjectUrls.set(normalized, objectUrl);
        return objectUrl;
    },

    openLocalFolderPicker: function() {
        const input = document.getElementById("mdwiki-ng_folder_input");
        if (input) {
            input.value = "";
            input.click();
        }
    },

    setLocalFilesMap: function(fileMap, rootName) {
        main.clearLocalFiles();
        main.localFiles = fileMap;
        main.localRootName = rootName || "MDWiki-ng";

        main.fetchNavigation();
        if (window.mdwiking && typeof window.mdwiking.fetchPageFromHash === "function") {
            window.mdwiking.fetchPageFromHash();
        } else {
            main.fetchPage("index.md");
        }
    },

    loadLocalFileList: function(fileList) {
        if (!fileList || fileList.length === 0) {
            return;
        }
        const fileMap = new Map();
        let rootName = "";
        for (let i = 0; i < fileList.length; i++) {
            const file = fileList[i];
            const rel = (file.webkitRelativePath || file.name).replace(/\\/g, "/");
            const firstSlash = rel.indexOf("/");
            let key = rel;
            if (firstSlash !== -1) {
                if (!rootName) {
                    rootName = rel.slice(0, firstSlash);
                }
                key = rel.slice(firstSlash + 1);
            }
            const normalized = main.normalizePath(key);
            if (normalized) {
                fileMap.set(normalized, file);
            }
        }
        main.setLocalFilesMap(fileMap, rootName || "Local Wiki");
    },

    readAllDirectoryEntries: function(directoryReader) {
        return new Promise((resolve, reject) => {
            const entries = [];
            const readBatch = () => {
                directoryReader.readEntries(batch => {
                    if (batch.length === 0) {
                        resolve(entries);
                    } else {
                        entries.push(...batch);
                        readBatch();
                    }
                }, reject);
            };
            readBatch();
        });
    },

    collectEntryFiles: async function(entry, prefix, fileMap) {
        if (entry.isFile) {
            const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
            const normalized = main.normalizePath(prefix + entry.name);
            if (normalized) {
                fileMap.set(normalized, file);
            }
        } else if (entry.isDirectory) {
            const reader = entry.createReader();
            const children = await main.readAllDirectoryEntries(reader);
            for (const child of children) {
                await main.collectEntryFiles(child, prefix + entry.name + "/", fileMap);
            }
        }
    },

    loadDroppedItems: async function(dataTransfer) {
        if (!dataTransfer) {
            return;
        }
        const items = dataTransfer.items;
        if (items && items.length > 0 && typeof items[0].webkitGetAsEntry === "function") {
            const entries = [];
            for (let i = 0; i < items.length; i++) {
                const entry = items[i].webkitGetAsEntry();
                if (entry) {
                    entries.push(entry);
                }
            }
            if (entries.length > 0) {
                const fileMap = new Map();
                let rootName = "Local Wiki";
                if (entries.length === 1 && entries[0].isDirectory) {
                    rootName = entries[0].name;
                    const reader = entries[0].createReader();
                    const children = await main.readAllDirectoryEntries(reader);
                    for (const child of children) {
                        await main.collectEntryFiles(child, "", fileMap);
                    }
                } else {
                    for (const entry of entries) {
                        await main.collectEntryFiles(entry, "", fileMap);
                    }
                }
                if (fileMap.size > 0) {
                    main.setLocalFilesMap(fileMap, rootName);
                    return;
                }
            }
        }
        if (dataTransfer.files && dataTransfer.files.length > 0) {
            main.loadLocalFileList(dataTransfer.files);
        }
    },

    initLocalFileMode: function() {
        main.renderDefaultLocalNavbar("MDWiki-ng");
        main.renderLocalFolderPrompt();
    },

    renderNavbarControls: function() {
        let html = `<div class="navbar-content ml-auto">`;
        if (main.isLocalFileMode()) {
            html += `<button class="btn btn-action mr-5" type="button" aria-label="Open wiki folder" title="Open wiki folder" onclick="window.mdwiking.openFolder()">`;
            html += `<i class="fas fa-folder-open" aria-hidden="true"></i>`;
            html += `</button>`;
        }
        html += `<button class="btn btn-action" type="button" aria-label="Toggle dark mode" title="Toggle dark mode" onclick="window.mdwiking.toggleDarkMode()">`;
        html += `<i id="mdwiki-ng_darkmode_icon" class="fas fa-moon" style="color: yellow;" aria-hidden="true"></i>`;
        html += `</button>`;
        html += `</div>`;
        return html;
    },

    renderDefaultLocalNavbar: function(titleText) {
        const safeTitle = escape(titleText || "MDWiki-ng", true);
        window.document.title = titleText || "MDWiki-ng";
        window.mdwiking.title = titleText || "MDWiki-ng";

        let result = `<a href="#" class="navbar-brand">${safeTitle}</a>`;
        result += main.renderNavbarControls();
        document.getElementById("topNavbar").innerHTML = result;
        main.renderDarkModeButton();
    },

    renderLocalFolderPrompt: function() {
        const content = document.getElementById("content");
        content.innerHTML = `
            <div class="card text-center p-20 local-dropzone" id="mdwiki-ng_dropzone">
                <h2 class="card-title">Open Local Wiki Folder</h2>
                <p class="text-muted">
                    Modern browsers block local HTML files from automatically reading sibling files on disk.
                    Select or drop your wiki folder (containing <code>index.md</code> and/or <code>navigation.md</code>) to browse it directly from your filesystem.
                </p>
                <div class="mt-20">
                    <button class="btn btn-primary btn-lg" type="button" onclick="window.mdwiking.openFolder()">
                        <i class="fas fa-folder-open mr-5" aria-hidden="true"></i>
                        Select Wiki Folder
                    </button>
                </div>
                <p class="text-muted font-size-12 mt-15 mb-0">
                    Tip: You can also drag and drop a folder anywhere onto this window.
                </p>
            </div>
        `;
    },

    renderLocalNotFound: function(requestedPath) {
        const mdFiles = Array.from(main.localFiles.keys())
            .filter(p => p.toLowerCase().endsWith(".md"))
            .sort();
        const safePath = escape(requestedPath, true);
        let listHtml = "";
        if (mdFiles.length > 0) {
            listHtml = `<p class="mt-15">Available Markdown files in <strong>${escape(main.localRootName, true)}</strong>:</p><ul>`;
            mdFiles.forEach(filePath => {
                const encodedHref = `#!/${filePath.split("/").map(encodeURIComponent).join("/")}`;
                listHtml += `<li><a href="${encodedHref}" class="hyperlink-underline">${escape(filePath, true)}</a></li>`;
            });
            listHtml += `</ul>`;
        } else {
            listHtml = `<p class="text-muted">No <code>.md</code> files were found in the selected folder.</p>`;
        }
        document.getElementById("content").innerHTML = `
            <div class="card p-20">
                <h2 class="card-title">File not found: <code>${safePath}</code></h2>
                ${listHtml}
                <div class="mt-15">
                    <button class="btn btn-primary" type="button" onclick="window.mdwiking.openFolder()">
                        <i class="fas fa-folder-open mr-5" aria-hidden="true"></i>
                        Select Another Folder
                    </button>
                </div>
            </div>
        `;
    },

    fetchNavigation: function() {
        if (main.isLocalFileMode()) {
            const navFile = main.getLocalFile("navigation.md");
            if (!navFile) {
                console.warn("navigation.md not found in selected local folder");
                main.renderDefaultLocalNavbar(main.localRootName || "MDWiki-ng");
                return;
            }
            navFile.text().then(main.renderNavigation, function(reason) {
                console.error("Failed to read local navigation.md, reason: " + reason);
                main.renderDefaultLocalNavbar(main.localRootName || "MDWiki-ng");
            });
            return;
        }

        fetch("navigation.md").then(function(resp) {
            if (!resp.ok) {
                console.warn(`navigation.md not fetched [${resp.status} - ${resp.statusText}]`);
            }
            else {
                resp.text().then(main.renderNavigation, function(reason) {
                    console.error("Failed to get navigation.md text, reason: " + reason);
                });
            }
        }, function(reason) {
            console.error(`Failed to retrieve navigation.md reason: ${reason}`);
        });
    },

    renderNavigation: function(text) {
        const marked = require('marked');

        let tokens = marked.lexer(text);

        let result = "";

        let isList = false;
        let i = 0;
        for (let i = 0; i < tokens.length; i++) {
            const token = tokens[i];

            switch (token.type) {
                case "heading":
                    if (i === 0) {
                        result += main.renderNavigationHeading(token);
                    }
                    result += `<ul class="navbar-nav d-none d-md-flex">`;
                    break;
                case "paragraph":
                    if (isList) {
                        // close the previous list
                        result += `</div></li>`;
                        isList = false;
                    }
                    let adjustNextForAmount = 0;
                    let makeLastTokenManu = false;
                    // Check if we have a list following the paragraph
                    let checkListOffset = i+1;
                    if (tokens.length > checkListOffset) {
                        let nextToken = tokens[checkListOffset];
                        if (nextToken.type === "space") {
                            checkListOffset += 1;
                            if (tokens.length > checkListOffset) {
                                nextToken = tokens[checkListOffset];
                            }
                        }
                        if (nextToken.type === "list") {
                            adjustNextForAmount = checkListOffset - i;
                            makeLastTokenManu = true;
                        }
                    }
                    for (let j = 0; j < token.tokens.length - (makeLastTokenManu ? 1 : 0); j++) {
                        const subtoken = token.tokens[j];
                        switch(subtoken.type) {
                            case "link":
                                result += `<li class="nav-item">${main.renderNavigationLink(subtoken, "nav-link")}</li>`;
                                break;
                        }
                    }
                    if (makeLastTokenManu) {
                        const replaceRegEx = / /gi;
                        const menuItemToken = token.tokens[token.tokens.length - 1];
                        const menuItemId = `nav-link-dropdown-toggle-${menuItemToken.text.replaceAll(replaceRegEx, '-')}`;
                        result += `<li class="nav-item dropdown with-arrow">`;
                        result += `<a class="nav-link" data-toggle="dropdown" id="${menuItemId}">`;
                        result += menuItemToken.text;
                        result += `<i class="fas fa-angle-down ml-5" aria-hidden="true"></i>`;
                        result += `</a>`;
                        result += `<div class="dropdown-menu dropdown-menu-center" aria-labelledby="${menuItemId}">`;
                    }
                    break;
                case "list":
                    isList = true;
                    token.items.forEach(listItem => {
                        let subToken = marked.lexer(listItem.text)[0];
                        switch (subToken.type) {
                            case "heading":
                                result += `<div class="dropdown-content"><i><b>${subToken.text}</b></i></div>`;
                                break;
                            case "paragraph":
                                result += main.renderNavigationLink(subToken.tokens[0], "dropdown-item");
                                break;
                        }
                    });
                    break;
                case "hr":
                    if (isList) {
                        result += `<div class="dropdown-divider"></div>`;
                    }
                    break;
                default:
                    break;
            }
        }

        result += "</ul>";

        // Add the Halfmoon darkmode toggle (and local folder picker button on file://)
        result += main.renderNavbarControls();

        document.getElementById("topNavbar").innerHTML = result;

        // Set the correct dark-mode toggle icon
        main.renderDarkModeButton();
    },

    renderDarkModeButton: function() {
        const icon = document.body.querySelector("#mdwiki-ng_darkmode_icon");
        if (!icon) {
            return;
        }
        if (document.body.classList.contains("dark-mode")) {
            icon.classList.remove("fa-moon");
            icon.classList.add("fa-sun");
        }
        else {
            icon.classList.remove("fa-sun");
            icon.classList.add("fa-moon");
        }
    },

    renderNavigationHeading: function(token) {
        // Also set the page title
        window.document.title = token.text;
        window.mdwiking.title = token.text;
        return `<a href="#" class="navbar-brand">${token.text}</a>`;
    },

    renderNavigationLink: function(token, linkClass, newWindow = true) {
        if (!main.isExternalUrl(token.href)) {
            if (token.href.startsWith("#")) {
                return `<a href="${escape(token.href)}" class="${linkClass}">${token.text}</a>`;
            }
            const normalized = main.normalizePath(token.href);
            const encodedHref = normalized.split("/").map(encodeURIComponent).join("/");
            return `<a href="#!/${encodedHref}" class="${linkClass}">${token.text}</a>`;
        }
        else {
            return `<a href="${escape(token.href)}" class="${linkClass}" target="${newWindow ? "_blank" : "_self"}">${token.text}</a>`;
        }
    },

    fetchPage: function(url) {
        main.currentPagePath = main.normalizePath(url) || "index.md";

        if (main.isLocalFileMode()) {
            if (!main.localFiles) {
                main.renderLocalFolderPrompt();
                return;
            }
            let file = main.getLocalFile(main.currentPagePath);
            if (!file && main.currentPagePath === "index.md") {
                for (const fallback of ["home.md", "README.md"]) {
                    const candidate = main.getLocalFile(fallback);
                    if (candidate) {
                        main.currentPagePath = fallback;
                        file = candidate;
                        break;
                    }
                }
                if (!file) {
                    const mdFiles = Array.from(main.localFiles.keys())
                        .filter(p => p.toLowerCase().endsWith(".md"));
                    if (mdFiles.length === 1) {
                        main.currentPagePath = mdFiles[0];
                        file = main.localFiles.get(mdFiles[0]);
                    }
                }
            }
            if (!file) {
                main.renderLocalNotFound(main.currentPagePath);
                return;
            }
            file.text().then(main.renderPage, function(reason) {
                console.error(`Failed to read local file ${main.currentPagePath}, reason: ${reason}`);
                main.renderLocalNotFound(main.currentPagePath);
            });
            return;
        }

        fetch(url).then(function(resp) {
            resp.text().then(main.renderPage);
        });
    },

    renderPage: function(text) {
        const marked = require('marked');

        const newRenderer = {
            heading(text, level, raw, slugger) {
                var output = "";
                const cssFontClass = `font-size-${20 - (level)} font-weight-bold`;
                const cssClass = (level === 1 ? "content-title pb-0 mb-0 font-weight-bold" : cssFontClass);
                if (this.options.headerIds) {

                    output = `<h${level} id="${this.options.headerPrefix}${slugger.slug(raw)}"
                                      class="${cssClass}">
                                ${text}
                            </h${level}>\n`;
                }
                else {
                    // ignore IDs
                    output = `<h${level} class="${cssClass}">${text}</h${level}>\n`;
                }

                if (level === 1) {
                    output += this.hr() + '\n';
                }

                return output;
            },
            link(href, title, text) {
                href = cleanUrl(this.options.sanitize, this.options.baseUrl, href);
                if (href === null) {
                    return text;
                }
                const titleAttrib = (title === null || title === undefined)
                                    ? ''
                                    : ` title="${title}"`;

                if (main.isExternalUrl(href)) {
                    return `<a href="${escape(href)}" target="_blank" class="hyperlink-underline"${titleAttrib}>${text}</a>`;
                }

                if (main.isLocalFileMode() && !href.startsWith("#")) {
                    const resolved = main.resolveRelativePath(href, main.currentPagePath);
                    if (resolved.toLowerCase().endsWith(".md")) {
                        const encodedHref = resolved.split("/").map(encodeURIComponent).join("/");
                        return `<a href="#!/${encodedHref}" class="hyperlink-underline"${titleAttrib}>${text}</a>`;
                    }
                    const objectUrl = main.getLocalObjectUrl(resolved);
                    if (objectUrl) {
                        return `<a href="${objectUrl}" target="_blank" class="hyperlink-underline"${titleAttrib}>${text}</a>`;
                    }
                }

                return `<a href="${escape(href)}" class="hyperlink-underline"${titleAttrib}>${text}</a>`;
            },
            codespan(code){
                return `<code class="code">${code}</code>`;
            },
            code(code, infostring, escaped) {
                const lang = (infostring || '').match(/\S*/)[0];
                if (this.options.highlight) {
                  const out = this.options.highlight(code, lang);
                  if (out != null && out !== code) {
                    escaped = true;
                    code = out;
                  }
                }

                if (!lang) {
                  return '<div class="card">'
                         + '<pre class="is-card">'
                         + '<code>'
                         + (escaped ? code : escape(code, true))
                         + '</code></pre></div>';
                }

                return '<div class="card">'
                       + '<span class="card-title code m-0 p-0">' + escape(lang, true) + '</span>'
                       + '<pre>'
                       + '<code class="hljs '
                         + this.options.langPrefix
                         + escape(lang, true)
                       + '">'
                       + (escaped ? code : escape(code, true))
                       + '</code></pre></div>';
            },
            image(href, title, text) {
                href = cleanUrl(this.options.sanitize, this.options.baseUrl, href);
                if (href === null) {
                    return text;
                }
                let src = href;
                if (main.isLocalFileMode() && !main.isExternalUrl(href) && !href.startsWith("data:")) {
                    const resolved = main.resolveRelativePath(href, main.currentPagePath);
                    const objectUrl = main.getLocalObjectUrl(resolved);
                    if (objectUrl) {
                        src = objectUrl;
                    }
                }
                const titleAttrib = (title === null || title === undefined)
                                    ? ''
                                    : ` title="${escape(title, true)}"`;
                return `<img src="${src}" class="img-fluid" alt="${escape(text || '', true)}"${titleAttrib}>`;
            },
            list(body, isOrdered, startNumber){
                const type = isOrdered ? "ol" : "ul";
                const startAt = (isOrdered && startNumber !== 1)
                                ? (' start="' + startNumber + '"')
                                : '';
                return `<${type}${startAt}>${body}</${type}>`;
            },
            listitem(text, isTask, isChecked) {
                return `<li class="m-0">${text}</li>`;
            },
            table(header, body){
                return `<table class="table table-striped">
                            <thead>${header}</thead>
                            <tbody>${body}</tbody>
                        </table>`;
            },
            tablerow(content){
                return `<tr>${content}</tr>`;
            },
            tablecell(content, flags){
                const type = flags.header ? "th" : "td";
                const align = flags.align
                              ? (' style="text-align: ' + flags.align + '"')
                              : '';
                return `<${type}${align}>${content}</${type}>`;
            },

        };
        marked.use({
            renderer: newRenderer,
            highlight: function(code, language) {
                const hljs = require('highlight.js');
                const validLanguage = hljs.getLanguage(language) ? language : 'plaintext';
                return hljs.highlight(code, {language: validLanguage}).value;
            },
            smartLists: true,
            smartypants: true,
        });
        const tokens = marked.lexer(text);
        if (tokens.length > 0 && tokens[0].type === "heading") {
            // also change the title to the new heading
            window.document.title = window.mdwiking.title
                ? `${tokens[0].text} :: ${window.mdwiking.title}`
                : tokens[0].text;
        }
        document.getElementById("content").innerHTML
                    = marked.parse(text);

        hljs.highlightAll();
        hljs.initLineNumbersOnLoad();
    },
}

export default main;