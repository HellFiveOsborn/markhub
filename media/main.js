const vscode = acquireVsCodeApi();

// Import DOMPurify for XSS protection
// DOMPurify is loaded via script tag in HTML

console.log('Markhub main.js loaded');

// Font size state
const state = vscode.getState() || {};
let fontSize = state.fontSize || 16;
const minFontSize = 10;
const maxFontSize = 32;

// Wait for DOM to be ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

function init() {
    console.log('Initializing Markhub controls');

    // Setup double-click handler
    setupDoubleClickHandler();

    // Setup zoom controls
    setupZoomControls();

    // Setup Mermaid controls (wait for Mermaid to render)
    setTimeout(setupMermaidControls, 500);

    // Setup image overlays
    setupImageOverlays();

    // Setup code copy buttons
    setupCodeCopyButtons();

    // Setup theme handling
    setupThemeHandling();

    // Setup loading indicator
    setupLoadingIndicator();
}

function setupLoadingIndicator() {
    // Listen for messages from the extension
    window.addEventListener('message', event => {
        const message = event.data;
        const loadingIndicator = document.getElementById('loading-indicator');

        switch (message.type) {
            case 'renderStart':
                if (loadingIndicator) {
                    loadingIndicator.classList.add('visible');
                }
                break;
            case 'renderComplete':
                if (loadingIndicator) {
                    loadingIndicator.classList.remove('visible');
                }
                break;
            case 'updateContent':
                // Update markdown content without losing state (scroll, font size, etc.)
                const markdownBody = document.querySelector('.markdown-body');
                if (markdownBody && message.content) {
                    // Save current scroll position
                    const scrollPos = window.scrollY;

                    // Update content
                    markdownBody.innerHTML = DOMPurify.sanitize(message.content);

                    // Re-initialize syntax highlighting for new content
                    if (typeof hljs !== 'undefined') {
                        markdownBody.querySelectorAll('pre code').forEach((block) => {
                            hljs.highlightElement(block);
                        });
                    }

                    // Re-initialize Mermaid for new diagrams
                    if (typeof mermaid !== 'undefined') {
                        const mermaidDivs = markdownBody.querySelectorAll('.mermaid');
                        if (mermaidDivs.length > 0) {
                            mermaid.init(undefined, mermaidDivs);
                        }
                    }

                    // Re-setup controls for new content
                    setTimeout(() => {
                        setupMermaidControls();
                        setupImageOverlays();
                        setupCodeCopyButtons();
                    }, 100);

                    // Restore scroll position
                    window.scrollTo(0, scrollPos);
                }
                break;
            case 'captureScreenshot':
                captureScreenshot();
                break;
        }
    });

    // Hide loading indicator on initial page load
    setTimeout(() => {
        const loadingIndicator = document.getElementById('loading-indicator');
        if (loadingIndicator) {
            loadingIndicator.classList.remove('visible');
        }
    }, 100);
}

function setupThemeHandling() {
    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
                updateTheme();
            }
        });
    });

    observer.observe(document.body, {
        attributes: true
    });

    // Initial update
    updateTheme();
}

function updateTheme() {
    const isDark = document.body.classList.contains('vscode-dark');
    const highlightStyle = document.getElementById('highlight-style');

    if (highlightStyle) {
        highlightStyle.textContent = isDark ? window.highlightCssDarkContent : window.highlightCssLightContent;
    }

    // Re-render mermaid if needed (this is tricky as mermaid doesn't support dynamic theme switching easily without re-render)
    // For now, we'll just reload the window if the theme changes significantly, or we can try to re-initialize mermaid.
    // A simple reload might be jarring. Let's try to re-init if possible, or just accept that mermaid might need a reload.
    // Actually, mermaid.init() might work.

    // Check if mermaid theme needs update
    // This part is complex because mermaid config is set at init. 
    // We might need to post a message to the extension to request a re-render or handle it here.
    // For this iteration, let's focus on syntax highlight.
}

function setupDoubleClickHandler() {
    const markdownBody = document.querySelector('.markdown-body');

    if (markdownBody) {
        console.log('Double-click handler attached to .markdown-body');
        markdownBody.addEventListener('dblclick', (event) => {
            // Don't trigger on links or images
            if (event.target.tagName === 'A' || event.target.tagName === 'IMG') {
                return;
            }

            console.log('Double-click detected, sending edit message');
            event.preventDefault();
            event.stopPropagation();

            vscode.postMessage({
                type: 'edit'
            });
        });
    } else {
        console.error('.markdown-body not found!');
    }
}

function setupZoomControls() {
    const zoomInBtn = document.getElementById('zoom-in');
    const zoomOutBtn = document.getElementById('zoom-out');

    if (zoomInBtn) {
        console.log('Zoom in button found');
        zoomInBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            console.log('Zoom in clicked');
            if (fontSize < maxFontSize) {
                fontSize += 2;
                updateFontSize();
            }
        });
    } else {
        console.error('zoom-in button not found');
    }

    if (zoomOutBtn) {
        console.log('Zoom out button found');
        zoomOutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            console.log('Zoom out clicked');
            if (fontSize > minFontSize) {
                fontSize -= 2;
                updateFontSize();
            }
        });
    } else {
        console.error('zoom-out button not found');
    }
}

function updateFontSize() {
    const markdownBody = document.querySelector('.markdown-body');
    if (markdownBody) {
        markdownBody.style.fontSize = fontSize + 'px';
        console.log('Font size updated to:', fontSize);

        // Save state
        vscode.setState({ fontSize });
    }
}

function setupMermaidControls() {
    const mermaidDivs = document.querySelectorAll('.mermaid');
    console.log('Found', mermaidDivs.length, 'mermaid diagrams');

    mermaidDivs.forEach((mermaidDiv, index) => {
        // Wrap in container
        const container = document.createElement('div');
        container.className = 'mermaid-container';
        container.dataset.index = index;

        // Prevent double-click from triggering editor mode
        container.addEventListener('dblclick', (e) => {
            e.stopPropagation();
        });

        mermaidDiv.parentNode.insertBefore(container, mermaidDiv);
        container.appendChild(mermaidDiv);

        // Store original mermaid source
        const mermaidSource = mermaidDiv.textContent || mermaidDiv.innerText;
        container.dataset.source = mermaidSource;

        // Add controls
        const topControls = createTopControls(container, mermaidDiv);
        const bottomControls = createBottomControls(container, mermaidDiv);
        container.appendChild(topControls);
        container.appendChild(bottomControls);

        // Initialize transform state
        container.dataset.scale = '1';
        container.dataset.translateX = '0';
        container.dataset.translateY = '0';
    });
}

function createTopControls(container, mermaidDiv) {
    const controls = document.createElement('div');
    controls.className = 'mermaid-controls-top';
    controls.innerHTML = `
        <button class="mermaid-btn" data-action="expand" title="Expandir">
            ${window.icons.expand}
        </button>
        <button class="mermaid-btn" data-action="copy" title="Copiar">
            ${window.icons.copy}
        </button>
    `;

    controls.querySelectorAll('.mermaid-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            handleMermaidAction(btn.dataset.action, container, mermaidDiv);
        });
    });

    return controls;
}

function createBottomControls(container, mermaidDiv) {
    const controls = document.createElement('div');
    controls.className = 'mermaid-controls-bottom';
    controls.innerHTML = `
        <div class="mermaid-controls-grid">
            <div></div>
            <button class="mermaid-btn" data-action="up" title="⬆">
                ${window.icons.up}
            </button>
            <button class="mermaid-btn" data-action="zoom-in" title="Zoom +">
                ${window.icons.zoomIn}
            </button>
            <button class="mermaid-btn" data-action="left" title="⬅">
                ${window.icons.left}
            </button>
            <button class="mermaid-btn" data-action="reset" title="Resetar">
                ${window.icons.reset}
            </button>
            <button class="mermaid-btn" data-action="right" title="➡">
                ${window.icons.right}
            </button>
            <div></div>
            <button class="mermaid-btn" data-action="down" title="⬇">
                ${window.icons.down}
            </button>
            <button class="mermaid-btn" data-action="zoom-out" title="Zoom -">
                ${window.icons.zoomOut}
            </button>
        </div>
    `;

    controls.querySelectorAll('.mermaid-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            handleMermaidAction(btn.dataset.action, container, mermaidDiv);
        });
    });

    return controls;
}

function handleMermaidAction(action, container, mermaidDiv) {
    const moveStep = 50;
    const zoomStep = 0.1;

    let scale = parseFloat(container.dataset.scale);
    let translateX = parseFloat(container.dataset.translateX);
    let translateY = parseFloat(container.dataset.translateY);

    switch (action) {
        case 'expand':
            if (container.classList.contains('expanded')) {
                container.classList.remove('expanded');
                // Update icon to expand
                const btn = container.querySelector('[data-action="expand"]');
                if (btn) btn.innerHTML = window.icons.expand;
            } else {
                container.classList.add('expanded');
                // Update icon to collapse
                const btn = container.querySelector('[data-action="expand"]');
                if (btn) btn.innerHTML = window.icons.collapse;
            }
            break;
        case 'copy':
            const source = container.dataset.source;
            if (source) {
                const markdownCode = '```mermaid\n' + source + '\n```';
                navigator.clipboard.writeText(markdownCode).then(() => {
                    console.log('Mermaid code copiado!');
                    const btn = container.querySelector('[data-action="copy"]');
                    if (btn) {
                        const originalContent = btn.innerHTML;
                        btn.innerHTML = window.icons.copySuccess;
                        setTimeout(() => {
                            btn.innerHTML = originalContent;
                        }, 2000);
                    }
                });
            }
            break;
        case 'up':
            translateY += moveStep;  // Inverted: + moves content down (visually up)
            break;
        case 'down':
            translateY -= moveStep;  // Inverted: - moves content up (visually down)
            break;
        case 'left':
            translateX += moveStep;  // Inverted: + moves content right (visually left)
            break;
        case 'right':
            translateX -= moveStep;  // Inverted: - moves content left (visually right)
            break;
        case 'zoom-in':
            scale += zoomStep;
            break;
        case 'zoom-out':
            scale = Math.max(0.1, scale - zoomStep);
            break;
        case 'reset':
            scale = 1;
            translateX = 0;
            translateY = 0;
            container.classList.remove('expanded');
            break;
    }

    // Update dataset
    container.dataset.scale = scale;
    container.dataset.translateX = translateX;
    container.dataset.translateY = translateY;

    // Apply transform
    mermaidDiv.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;
}

function setupImageOverlays() {
    const images = document.querySelectorAll('.markdown-body img');

    images.forEach(img => {
        // Wrap image in container
        const container = document.createElement('div');
        container.className = 'image-container';

        img.parentNode.insertBefore(container, img);
        container.appendChild(img);

        // Add overlay
        const overlay = document.createElement('div');
        overlay.className = 'image-overlay';
        overlay.innerHTML = `
            <button class="image-zoom-btn" title="Ampliar">
                ${window.icons.zoomIn}
            </button>
        `;
        container.appendChild(overlay);

        // Add click handler
        const zoomBtn = overlay.querySelector('.image-zoom-btn');
        zoomBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            container.classList.add('expanded');

            // Create and add close button
            const closeBtn = document.createElement('button');
            closeBtn.className = 'image-close-btn';
            closeBtn.title = 'Fechar';
            closeBtn.innerHTML = window.icons.collapse; // Using collapse icon as close

            closeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                container.classList.remove('expanded');
                closeBtn.remove();
            });

            container.appendChild(closeBtn);
        });

        // Close on click outside (optional, but good UX)
        container.addEventListener('click', (e) => {
            if (container.classList.contains('expanded') && e.target === container) {
                container.classList.remove('expanded');
                const closeBtn = container.querySelector('.image-close-btn');
                if (closeBtn) closeBtn.remove();
            }
        });
    });
}

function setupCodeCopyButtons() {
    const codeBlocks = document.querySelectorAll('.markdown-body pre > code');

    codeBlocks.forEach(codeBlock => {
        const pre = codeBlock.parentElement;

        // Don't add to mermaid blocks
        if (codeBlock.classList.contains('language-mermaid')) {
            return;
        }

        // Wrap pre in container
        const container = document.createElement('div');
        container.className = 'code-block-container';

        pre.parentNode.insertBefore(container, pre);
        container.appendChild(pre);

        // Add copy button
        const copyBtn = document.createElement('button');
        copyBtn.className = 'code-copy-btn';
        copyBtn.title = 'Copiar código';
        copyBtn.innerHTML = window.icons.copy;

        copyBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();

            const code = codeBlock.textContent;
            navigator.clipboard.writeText(code).then(() => {
                copyBtn.classList.add('copied');
                copyBtn.innerHTML = window.icons.copySuccess;
                setTimeout(() => {
                    copyBtn.classList.remove('copied');
                    copyBtn.innerHTML = window.icons.copy;
                }, 2000);
            });
        });

        container.appendChild(copyBtn);
    });
}

function captureScreenshot() {
    const markdownBody = document.querySelector('.markdown-body');
    if (markdownBody) {
        // Get the theme background color
        const themeBg = getComputedStyle(document.body).backgroundColor;

        html2canvas(markdownBody, {
            backgroundColor: themeBg, // Force theme background
            scale: window.devicePixelRatio * 2, // Super High resolution
            logging: false,
            useCORS: true, // Handle cross-origin images/fonts
            allowTaint: true,
            onclone: (clonedDoc) => {
                const clonedBody = clonedDoc.querySelector('.markdown-body');
                if (clonedBody) {
                    // Add padding for a better looking screenshot
                    clonedBody.style.padding = '40px';
                    clonedBody.style.boxSizing = 'border-box';
                    // Ensure background covers the whole area
                    clonedBody.style.backgroundColor = themeBg;
                    // Ensure full width to prevent cramping
                    clonedBody.style.width = '100%';
                    clonedBody.style.maxWidth = 'none';
                }
            }
        }).then(canvas => {
            const base64Data = canvas.toDataURL('image/png');
            vscode.postMessage({
                type: 'saveScreenshot',
                data: base64Data
            });
        }).catch(err => {
            console.error('Screenshot failed:', err);
            vscode.postMessage({
                type: 'error',
                message: 'Failed to capture screenshot: ' + err.message
            });
        });
    }
}
