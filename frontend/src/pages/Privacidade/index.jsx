import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {Front as EntradaDaCasa} from '../../components/House';
import api from '../../services/api';

export default function Privacidade(){
  const [policy,setPolicy]=useState(null);
  const [erro,definirErro]=useState(false);
  useEffect(()=>{
    let ativo=true;
    api.get('/public/privacy').then(({data: dados})=>{if(ativo)setPolicy(dados)})
      .catch(()=>{if(ativo)definirErro(true)});
    return ()=>{ativo=false};
  },[]);
  return (
    <EntradaDaCasa footer={<Link to="/" className="house-link">Voltar ao início</Link>}>
      <h1>Privacidade</h1>
      <p>Usamos seus dados para preparar, entregar e registrar o pedido.</p>
      <h2>Pedidos pelo site</h2>
      <p>Pedimos nome, telefone e CPF para identificar e contatar quem faz um pedido de retirada ou delivery, ou guarda uma seleção para comer na pizzaria. O CPF é guardado de forma cifrada e fica fora do comprovante e das telas da equipe. Entregas também usam o endereço. Consultamos ViaCEP e Google Routes para validar o CEP, calcular a distância e cotar o frete.</p>
      <h2>Pedidos pelo WhatsApp</h2>
      <p>Quando o canal está disponível, a Meta processa as mensagens e a OpenAI interpreta o texto dos itens. Informe apenas os dados pedidos em cada etapa e evite dados pessoais nas observações do pedido.</p>
      <h2>Localização e retenção</h2>
      <p>A posição do motoboy fica visível no rastreio durante a rota. O rascunho do atendimento pelo WhatsApp expira após 30 minutos sem atividade.</p>
      {policy&&<p>O prazo configurado para retirar os dados de contato e CPF do histórico de pedidos é de {policy.retentionDays} dias.</p>}
      {erro&&<p role="status">O prazo de retenção está temporariamente indisponível.</p>}
      <h2>Contato</h2>
      <p>{policy?.contact || 'Procure a equipe da pizzaria para solicitar acesso ou correção dos seus dados.'}</p>
    </EntradaDaCasa>
  );
}
