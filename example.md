# Exemplo de Recursos do Markhub

Este arquivo demonstra as capacidades de renderização do Markhub.

## 1. Alertas do GitHub

Suporte nativo para os novos alertas do GitHub:

> [!NOTE]
> Notas úteis e informações adicionais.

> [!TIP]
> Dicas para melhorar sua produtividade.

> [!IMPORTANT]
> Informações cruciais para o sucesso.

> [!WARNING]
> Avisos sobre potenciais problemas.

> [!CAUTION]
> Ações que podem ter consequências negativas.

## 2. Diagramas Mermaid Interativos

O Markhub oferece controles interativos (Zoom, Pan, Move) para seus diagramas.

```mermaid
graph TD
    A[Início] --> B{Existe Erro?}
    B -- Sim --> C[Corrigir]
    C --> D[Testar]
    D --> B
    B -- Não --> E[Deploy]
    E --> F[Fim]
```

```mermaid
sequenceDiagram
    participant U as Usuário
    participant S as Sistema
    U->>S: Solicita Dados
    S-->>U: Retorna Dados
```

## 3. Syntax Highlighting com Tema Automático

O código se adapta automaticamente ao tema do seu VS Code (Claro/Escuro).

```javascript
function saudacao(nome) {
    console.log(`Olá, ${nome}!`);
    return true;
}
```

```python
def fibonacci(n):
    if n <= 1:
        return n
    return fibonacci(n-1) + fibonacci(n-2)
```

## 4. Listas de Tarefas

- [x] Instalar Markhub
- [x] Testar renderização
- [ ] Deixar uma avaliação 5 estrelas
- [ ] Contribuir com o projeto

## 5. Tabelas

| Recurso | Markhub | VS Code Nativo |
| :--- | :---: | :---: |
| Mermaid Interativo | ✅ | ❌ |
| GitHub Alerts | ✅ | ⚠️ (Básico) |
| Zoom em Imagens | ✅ | ❌ |
| Controles de Fonte | ✅ | ❌ |

## 6. Imagens (com Zoom)

Clique na imagem abaixo para testar o zoom:

![Exemplo GIF](https://us1.discourse-cdn.com/flex020/uploads/gravityforms1/original/2X/3/3f70bf0b2d92b6570c2b6c07f46d1958e76a404b.gif)