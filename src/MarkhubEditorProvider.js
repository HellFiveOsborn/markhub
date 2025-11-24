const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const MarkdownIt = require('../media/libs/markdown-it.js');
const MarkdownItGitHubAlerts = require('../media/libs/markdown-it-github-alerts.js');
const MarkdownItTaskLists = require('../media/libs/markdown-it-task-lists.min.js');
const MarkdownItEmoji = require('../media/libs/markdown-it-emoji.min.js');

class MarkhubEditorProvider {
    static activeCustomEditor = undefined;

    static register(context) {
        const provider = new MarkhubEditorProvider(context);
        const providerRegistration = vscode.window.registerCustomEditorProvider(MarkhubEditorProvider.viewType, provider, {
            webviewOptions: {
                retainContextWhenHidden: true,
            }
        });
        return providerRegistration;
    }

    static createPreview(context, uri) {
        const panel = vscode.window.createWebviewPanel(
            'markhub.previewStandalone',
            'Preview ' + path.basename(uri.fsPath),
            vscode.ViewColumn.Active,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'media')]
            }
        );
        panel.iconPath = new vscode.ThemeIcon('notebook-render-output');

        const provider = new MarkhubEditorProvider(context);
        vscode.workspace.openTextDocument(uri).then(document => {
            provider.setupWebview(panel, document);
        });
    }

    static viewType = 'markhub.preview';

    constructor(context) {
        this.context = context;
        this.lastRenderedContent = new Map(); // Store last rendered content per document URI
    }

    async resolveCustomTextEditor(document, webviewPanel, _token) {
        // Check if the document is empty
        if (document.getText().trim().length === 0) {
            // Switch to default text editor asynchronously to avoid "OverlayWebview has been disposed" error
            // caused by race condition during editor resolution
            setTimeout(() => {
                vscode.commands.executeCommand('vscode.openWith', document.uri, 'default');
            }, 0);
            return;
        }

        // Setup the webview
        this.setupWebview(webviewPanel, document);
    }

    setupWebview(webviewPanel, document) {
        // Track active webview for screenshot command
        webviewPanel.onDidChangeViewState(e => {
            if (e.webviewPanel.active) {
                MarkhubEditorProvider.activeCustomEditor = webviewPanel;
            } else if (MarkhubEditorProvider.activeCustomEditor === webviewPanel) {
                MarkhubEditorProvider.activeCustomEditor = undefined;
            }
        });

        if (webviewPanel.active) {
            MarkhubEditorProvider.activeCustomEditor = webviewPanel;
        }

        webviewPanel.webview.options = {
            enableScripts: true,
            localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'media')]
        };

        // Update title and icon
        // Use setTimeout to ensure these changes apply after VS Code's initial setup
        setTimeout(() => {
            webviewPanel.title = 'Preview ' + path.basename(document.uri.fsPath);
            webviewPanel.iconPath = new vscode.ThemeIcon('notebook-render-output');
        }, 0);

        const content = document.getText();
        this.lastRenderedContent.set(document.uri.toString(), content);
        webviewPanel.webview.html = this.getHtmlForWebview(webviewPanel.webview, content);

        const changeDocumentSubscription = vscode.workspace.onDidChangeTextDocument(e => {
            if (e.document.uri.toString() === document.uri.toString()) {
                // Only re-render if there were actual content changes
                // contentChanges.length === 0 means the event was fired without actual changes (e.g., tab switch)
                if (e.contentChanges.length > 0) {
                    const newContent = e.document.getText();
                    const lastContent = this.lastRenderedContent.get(document.uri.toString());

                    // Double-check with content comparison for safety
                    if (newContent !== lastContent) {
                        this.lastRenderedContent.set(document.uri.toString(), newContent);

                        // Use postMessage to update content instead of replacing HTML
                        // This preserves the webview state (scroll position, font size, etc.)
                        webviewPanel.webview.postMessage({
                            type: 'updateContent',
                            content: this.renderMarkdownContent(newContent)
                        });
                    }
                }
            }
        });

        webviewPanel.webview.onDidReceiveMessage(async e => {
            switch (e.type) {
                case 'edit':
                    try {
                        await vscode.commands.executeCommand('vscode.openWith', document.uri, 'default');
                        // Close the preview to simulate a toggle behavior
                        webviewPanel.dispose();
                    } catch (err) {
                        console.error('Failed to open text editor:', err);
                    }
                    return;
                case 'saveScreenshot':
                    if (e.data) {
                        const base64Data = e.data.replace(/^data:image\/png;base64,/, "");
                        const buffer = Buffer.from(base64Data, 'base64');

                        const uri = await vscode.window.showSaveDialog({
                            defaultUri: vscode.Uri.file(path.basename(document.uri.fsPath, '.md') + '-screenshot.png'),
                            filters: {
                                'Images': ['png']
                            }
                        });

                        if (uri) {
                            await vscode.workspace.fs.writeFile(uri, buffer);
                            vscode.window.showInformationMessage('Captura de tela salva com sucesso!');
                        }
                    }
                    return;
            }
        });

        webviewPanel.onDidDispose(() => {
            changeDocumentSubscription.dispose();
        });
    }

    renderMarkdownContent(content) {
        // Pre-process Iframe/Embeds
        content = this.parseIframes(content);

        const md = new MarkdownIt({
            html: true,
            linkify: true,
            typographer: true,
            highlight: function (str, lang) {
                // Special handling for Mermaid diagrams
                if (lang === 'mermaid') {
                    return `<div class="mermaid">${str}</div>`;
                }

                // Regular code blocks with syntax highlighting
                if (lang) {
                    return `<pre><code class="language-${lang}">${md.utils.escapeHtml(str)}</code></pre>`;
                }
                return `<pre><code>${md.utils.escapeHtml(str)}</code></pre>`;
            }
        });

        md.use(MarkdownItGitHubAlerts);
        md.use(MarkdownItTaskLists);
        md.use(MarkdownItEmoji);

        return md.render(content);
    }

    getHtmlForWebview(webview, content) {
        // Use renderMarkdownContent to generate markdown HTML
        const renderedMarkdown = this.renderMarkdownContent(content);

        const extensionPath = this.context.extensionPath;
        const readCss = (relativePath) => fs.readFileSync(path.join(extensionPath, relativePath), 'utf8');

        // Read CSS content for inlining (fixes html2canvas missing styles)
        const resetCss = readCss('media/reset.css');
        const markdownCss = readCss('media/github-markdown.css');
        const localCss = readCss('media/styles-js.css');
        const enhancedCss = readCss('media/styles-enhanced.css');
        const highlightDarkCss = readCss('media/libs/highlight-github-dark.min.css');
        const highlightLightCss = readCss('media/libs/highlight-github.min.css');

        // Handle Bootstrap Icons (replace font paths)
        let bootstrapIconsCss = readCss('media/libs/bootstrap-icons.css');
        const fontPathUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'libs', 'fonts'));
        bootstrapIconsCss = bootstrapIconsCss.replace(/url\("\.\/fonts\//g, `url("${fontPathUri}/`);

        const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'main.js'));
        const mermaidLocalUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'libs', 'mermaid.min.js'));
        const highlightJsUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'libs', 'highlight.min.js'));
        const html2canvasUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'libs', 'html2canvas.min.js'));
        const dompurifyUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'libs', 'dompurify.min.js'));

        // Icons
        const icons = {
            expand: '<i class="bi bi-arrows-fullscreen"></i>',
            collapse: '<i class="bi bi-fullscreen-exit"></i>',
            copy: '<i class="bi bi-clipboard"></i>',
            copySuccess: '<i class="bi bi-check-lg"></i>',
            up: '<i class="bi bi-arrow-up"></i>',
            down: '<i class="bi bi-arrow-down"></i>',
            left: '<i class="bi bi-arrow-left"></i>',
            right: '<i class="bi bi-arrow-right"></i>',
            zoomIn: '<i class="bi bi-zoom-in"></i>',
            zoomOut: '<i class="bi bi-zoom-out"></i>',
            reset: '<i class="bi bi-arrow-counterclockwise"></i>',
            textSizeUp: '<i class="bi bi-zoom-in"></i>',
            textSizeDown: '<i class="bi bi-zoom-out"></i>'
        };

        return `<!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} https: data: blob:; frame-src https:; style-src ${webview.cspSource} 'unsafe-inline'; script-src ${webview.cspSource} 'unsafe-inline'; font-src ${webview.cspSource};">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <style>
                    ${resetCss}
                    ${markdownCss}
                    ${localCss}
                    ${enhancedCss}
                    ${bootstrapIconsCss}
                </style>
                <style id="highlight-style">
                    ${highlightDarkCss}
                </style>
                <title>Markhub Preview</title>
                <script>
                    window.highlightCssDarkContent = ${JSON.stringify(highlightDarkCss)};
                    window.highlightCssLightContent = ${JSON.stringify(highlightLightCss)};
                </script>

            </head>
            <body>
                <div class="loading-indicator" id="loading-indicator">
                    <div class="loading-spinner"></div>
                </div>
                <div class="zoom-controls">
                    <button id="zoom-out" class="zoom-btn" title="Diminuir fonte" aria-label="Diminuir tamanho da fonte">
                        ${icons.textSizeDown}
                    </button>
                    <button id="zoom-in" class="zoom-btn" title="Aumentar fonte" aria-label="Aumentar tamanho da fonte">
                        ${icons.textSizeUp}
                    </button>
                </div>
                <div class="markdown-body">
                    ${renderedMarkdown}
                </div>
                <script src="${highlightJsUri}"></script>
                <script src="${mermaidLocalUri}"></script>
                <script src="${html2canvasUri}"></script>
                <script src="${dompurifyUri}"></script>
                <script>
                    // Initialize syntax highlighting
                    if (typeof hljs !== 'undefined') {
                        hljs.highlightAll();
                    }
                    
                    // Initialize Mermaid
                    if (typeof mermaid !== 'undefined') {
                        mermaid.initialize({ 
                            startOnLoad: true,
                            theme: 'dark'
                        });
                    }
                </script>
                <script>
                    window.icons = ${JSON.stringify(icons)};
                </script>
                <script src="${scriptUri}"></script>
            </body>
            </html>`;
    }

    parseIframes(content) {
        // Simple regex to wrap iframes in a responsive container
        // Matches <iframe ...></iframe>
        return content.replace(/<iframe\s+(?:[^>]*?)\s*(?:src="([^"]*)")?(?:[^>]*?)><\/iframe>/gi, (match) => {
            return `<div class="iframe-container">${match}</div>`;
        });
    }
}


module.exports = MarkhubEditorProvider;
