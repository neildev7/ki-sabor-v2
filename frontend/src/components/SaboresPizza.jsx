import './SaboresPizza.css';

// Renderiza os sabores de uma pizza (vindos do backend como "N fatias: Nome / ...")
// cada sabor em sua própria linha, um acima do outro, com a quantidade de fatias
// como nota da linha — exatamente como a cozinha precisa para montar meia a meia.
export default function SaboresPizza({ flavors, className = '' }) {
  const linhas = (flavors || '').split(' / ').filter(Boolean);
  return (
    <div className={`sabores-pizza ${className}`}>
      {linhas.length ? linhas.map((linha, i) => (
        <div key={i} className="sabor-linha" aria-label={linha}>{linha}</div>
      )) : <span className="sabor-vazio">sem sabores informados</span>}
    </div>
  );
}
