export function createNerClient({ baseUrl = '', signal, fetchImpl = globalThis.fetch } = {}) {
  return async (text, { texts } = {}) => {
    const batch = Array.isArray(texts);
    const timeout = AbortSignal.timeout(60000);
    try {
      const response = await fetchImpl(`${baseUrl}/api/entities${batch ? '/batch' : ''}`, {
        method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': batch ? 'application/json' : 'text/plain; charset=utf-8' },
        body: batch ? JSON.stringify({ texts }) : text,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      let data;
      if (response.headers.get('content-type')?.includes('application/json')) {
        try { data = await response.json(); } catch { /* Never expose an HTML or malformed response. */ }
      }
      if (!response.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : 'A análise com IA está indisponível. Tente novamente ou escolha Regras e validação.');
      if (!Array.isArray(data?.entities)) throw new Error('O servidor retornou uma resposta incompleta. Tente novamente.');
      return data.entities;
    } catch (e) {
      if (signal?.aborted) throw signal.reason || e;
      if (timeout.aborted || e.name === 'TimeoutError') throw new Error('A análise com IA demorou demais. Reduza o conteúdo ou escolha Regras e validação.');
      if (e instanceof TypeError) throw new Error('Não foi possível conectar à análise com IA. Verifique sua conexão e tente novamente.');
      throw e;
    }
  };
}
