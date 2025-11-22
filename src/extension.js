const vscode = require('vscode');
const MarkhubEditorProvider = require('./MarkhubEditorProvider');

function activate(context) {
    console.log('Markhub is active');
    context.subscriptions.push(MarkhubEditorProvider.register(context));

    context.subscriptions.push(vscode.commands.registerCommand('markhub.openPreview', (uri) => {
        const resource = uri || vscode.window.activeTextEditor?.document.uri;
        if (resource) {
            MarkhubEditorProvider.createPreview(context, resource);
        }
    }));

    context.subscriptions.push(vscode.commands.registerCommand('markhub.captureScreenshot', () => {
        const activeCustomEditor = MarkhubEditorProvider.activeCustomEditor;
        if (activeCustomEditor) {
            activeCustomEditor.webview.postMessage({ type: 'captureScreenshot' });
        } else {
            vscode.window.showInformationMessage('Markhub: Nenhuma visualização ativa encontrada para captura de tela.');
        }
    }));
}

module.exports = {
    activate
};
