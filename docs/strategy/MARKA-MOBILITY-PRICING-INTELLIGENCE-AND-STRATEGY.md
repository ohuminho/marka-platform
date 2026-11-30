# MARKA Mobility — Política de Tarifas e Cotação Vinculativa

**Estado:** política aprovada para implementação  
**Âmbito:** passageiros, motoristas, cotação, criação de viagem e liquidação  
**Moeda operacional:** AOA  
**Unidade interna:** minor units (100 minor units = 1 Kz)

## 1. Princípio comercial

O preço apresentado ao passageiro antes de pedir a viagem é o **preço final vinculativo**. Depois de confirmar o pedido, o passageiro não pode receber um aumento de tarifa por causa de trânsito, duração real, espera, procura, desvio ou diferença entre o percurso previsto e o executado.

A MARKA assume o risco entre a estimativa usada para formar a cotação e o custo efectivo da execução. O motorista recebe a remuneração calculada segundo a política de divisão em vigor; a diferença operacional não é transferida para o passageiro nem descontada unilateralmente ao motorista.

## 2. Formação da tarifa

A tarifa é calculada exclusivamente no servidor, com a configuração tarifária controlada pela MARKA:

- tarifa base;
- distância prevista do percurso;
- duração prevista do percurso;
- taxa de reserva, quando configurada;
- tarifa mínima aplicável à categoria.

A cotação apresenta um único total em AOA. Os valores são calculados em minor units e convertidos apenas para apresentação. O navegador não define nem pode alterar o valor da tarifa.

A duração e a distância usadas na cotação são estimativas de percurso. Não são mecanismos para cobrar posteriormente diferenças ao passageiro.

## 3. Ciclo de vida da cotação

1. O passageiro define partida, destino e categoria.
2. O servidor calcula o percurso e a tarifa para a categoria seleccionada.
3. O servidor guarda uma cotação com identificador aleatório, utilizador, organização, categoria, coordenadas, moeda, valor total, versão da política e validade.
4. A validade da cotação é de 10 minutos.
5. A interface apresenta o valor como **Preço final da viagem**.
6. Ao pedir a viagem, o servidor valida e consome a cotação na mesma transacção que cria o registo da viagem.
7. O valor confirmado fica guardado no registo da viagem e acompanha os processos financeiros até à liquidação.

Uma cotação expirada, já consumida, adulterada, pertencente a outro utilizador ou organização, ou incompatível com a categoria e percurso do pedido é rejeitada. O passageiro deve obter uma nova cotação.

## 4. Imutabilidade e idempotência

- A criação da viagem não volta a calcular a rota nem a tarifa.
- O valor recebido do navegador nunca é fonte de verdade.
- O identificador da cotação é de utilização única.
- A validação e o consumo usam bloqueio transaccional para impedir consumo concorrente.
- Uma repetição de pedido com a mesma chave de idempotência devolve a mesma viagem, sem duplicar registos.
- Uma repetição com conteúdo alterado não reutiliza a chave original.
- A conclusão da viagem, a finalização financeira e os mecanismos de recuperação têm de respeitar o valor guardado na cotação.
- Qualquer tentativa de alterar a tarifa na conclusão ou liquidação é bloqueada.

## 5. Disponibilidade de motoristas

O cálculo de percurso e a apresentação do preço não dependem da existência de motoristas disponíveis. A procura de motoristas só começa depois da acção explícita **Pedir viagem**.

Se não houver motorista disponível, o estado da procura pode mudar, mas o percurso e a cotação não são apagados. As tentativas de recuperação reutilizam a mesma viagem; não criam uma nova cobrança nem uma nova cotação consumida.

## 6. Promoções e estabilidade

A política base não utiliza aumento automático de preço por procura elevada.

Qualquer desconto é financiado pela MARKA e não reduz a percentagem acordada do motorista. Uma promoção só pode ser activada quando existir orçamento, limite por utilizador, limite global, período de validade, tarifa mínima sustentável e registo contabilístico da comparticipação.

Na ausência desses controlos, as promoções permanecem inactivas. Os valores-alvo de desconto são cenários de planeamento, não promessas comerciais.

## 7. Divisão da receita

Mantêm-se as divisões já definidas:

| Categoria | Plataforma MARKA | Motorista |
|---|---:|---:|
| Táxi | 12% | 88% |
| Moto-táxi | 10% | 90% |
| Carga | 10% | 90% |

Esta política não altera as percentagens, não cria carteira de fundos de terceiros e não autoriza a MARKA a custodiar valores pertencentes aos motoristas.

## 8. Pagamentos e liquidação

A tarifa confirmada é a base financeira da viagem. A conclusão em numerário exige confirmação explícita de recebimento pelo motorista. A conclusão de pagamentos digitais permanece bloqueada até existir confirmação verificável do prestador de pagamento.

A liquidação calcula a divisão acordada sobre o valor final imutável. Não pode introduzir taxas posteriores ao passageiro nem alterar retroactivamente a cotação.

## 9. Segurança, retenção e auditoria

Cada cotação deve estar associada a um utilizador e organização autenticados. O servidor valida a propriedade, validade, categoria, moeda, percurso e estado de consumo.

As cotações expiram após 10 minutos. Os registos expirados são limpos no fluxo de novas cotações do mesmo utilizador e organização. O registo da viagem conserva o snapshot financeiro necessário para auditoria e liquidação.

Indicadores operacionais mínimos:

- cotações emitidas, expiradas, rejeitadas e consumidas;
- taxa de conversão de cotação em pedido;
- tentativas de reutilização ou adulteração;
- falhas de cálculo de percurso;
- pedidos sem motorista;
- divergências entre valor cotado e valor de liquidação;
- distribuição e valor da comissão por categoria.

## 10. Dependência operacional de rotas

Uma cotação só pode ser emitida quando o servidor obtiver um percurso válido. Se o serviço de rotas falhar, a interface deve comunicar indisponibilidade e não inventar distância, duração ou preço.

A disponibilidade actual do cálculo de rotas depende da infraestrutura de routing configurada. Para garantir cobertura nacional, capacidade previsível e nível de serviço controlado, será necessária infraestrutura de routing dedicada e monitorizada. Esta necessidade é operacional e não altera o princípio de preço final vinculativo.

## 11. Critério de aceitação

O bloco de preço é considerado operacionalmente correcto quando:

- o passageiro vê o preço final antes de pedir;
- o servidor guarda a cotação;
- a viagem consome a cotação atomicamente;
- a tarifa não é recalculada na criação nem alterada na conclusão;
- os retries não duplicam viagens;
- a falta de motorista não apaga a cotação nem o percurso;
- a divisão de receita permanece inalterada;
- lint, testes unitários, compilação e deployment de produção passam.
