import { Component } from 'react';

export default class RenderBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <main className="guest-slip">
        <h1>Não foi possível abrir esta tela</h1>
        <p role="alert">Recarregue a página para tentar novamente.</p>
        <button className="house-action" onClick={() => window.location.reload()}>Recarregar</button>
        <a className="house-link" href="/">Voltar ao início</a>
      </main>;
    }
    return this.props.children;
  }
}
