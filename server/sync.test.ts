import { describe, expect, it, vi, beforeEach } from "vitest";
import { auditVendas, syncVendas, updateDimensoes, getSyncStats } from "./sync";

// Mock do módulo de banco de dados
vi.mock("./db", () => ({
  getDb: vi.fn().mockResolvedValue(null),
}));

// Mock do fetch global para simular a API externa
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe("sync — auditVendas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Configurar variáveis de ambiente para os testes
    process.env.API_BASE_URL = "https://api.example.com/vendas";
    process.env.API_UNIDADE_ID = "123";
    process.env.API_HASH = "test-hash";
  });

  it("retorna erro quando API_BASE_URL não está configurada", async () => {
    delete process.env.API_BASE_URL;
    const result = await auditVendas("2026-01-01", "2026-01-31");
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Credenciais da API externa não configuradas");
  });

  it("retorna erro quando a API externa falha", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: async () => "Internal Server Error",
    });
    const result = await auditVendas("2026-01-01", "2026-01-31");
    expect(result.ok).toBe(false);
    expect(result.error).toContain("API externa retornou status 500");
  });

  it("retorna resultado de auditoria quando API retorna dados", async () => {
    const mockVendas = [
      { vendaId: "V001", vendaData: "15/01/2026 10:00", produto: "Corte", valorBruto: 50, colaboradorId: "C1", clienteId: "CL1" },
      { vendaId: "V002", vendaData: "16/01/2026 11:00", produto: "Barba", valorBruto: 30, colaboradorId: "C1", clienteId: "CL2" },
    ];
    mockFetch.mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify(mockVendas),
    });
    const result = await auditVendas("2026-01-01", "2026-01-31");
    expect(result.ok).toBe(true);
    expect(result.mode).toBe("audit");
    expect(result.incoming?.api_rows_received).toBe(2);
    expect(result.incoming?.rows_mapped).toBe(2);
    expect(result.incoming?.missing_venda_id_rows).toBe(0);
  });

  it("detecta registros com vendaId ausente", async () => {
    const mockVendas = [
      { vendaId: "V001", vendaData: "15/01/2026", produto: "Corte", valorBruto: 50 },
      { vendaData: "16/01/2026", produto: "Barba", valorBruto: 30 }, // sem vendaId
    ];
    mockFetch.mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify(mockVendas),
    });
    const result = await auditVendas("2026-01-01", "2026-01-31");
    expect(result.ok).toBe(true);
    expect(result.incoming?.missing_venda_id_rows).toBe(1);
    expect(result.warnings?.length).toBeGreaterThan(0);
  });

  it("detecta registros com data inválida", async () => {
    const mockVendas = [
      { vendaId: "V001", vendaData: "data-invalida", produto: "Corte", valorBruto: 50 },
    ];
    mockFetch.mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify(mockVendas),
    });
    const result = await auditVendas("2026-01-01", "2026-01-31");
    expect(result.ok).toBe(true);
    expect(result.incoming?.invalid_date_rows).toBe(1);
  });

  it("suporta resposta da API em formato { vendas: [...] }", async () => {
    const mockVendas = [
      { vendaId: "V001", vendaData: "15/01/2026", produto: "Corte", valorBruto: 50 },
    ];
    mockFetch.mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify({ vendas: mockVendas }),
    });
    const result = await auditVendas("2026-01-01", "2026-01-31");
    expect(result.ok).toBe(true);
    expect(result.incoming?.api_rows_received).toBe(1);
  });

  it("retorna fetched_count=0 quando API retorna array vazio", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify([]),
    });
    const result = await auditVendas("2026-01-01", "2026-01-31");
    expect(result.ok).toBe(true);
    expect(result.incoming?.api_rows_received).toBe(0);
  });
});

describe("sync — syncVendas (sem banco)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.API_BASE_URL = "https://api.example.com/vendas";
    process.env.API_UNIDADE_ID = "123";
    process.env.API_HASH = "test-hash";
  });

  it("retorna erro quando banco não está disponível", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify([{ vendaId: "V001", vendaData: "15/01/2026" }]),
    });
    const result = await syncVendas("2026-01-01", "2026-01-31");
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Banco de dados não disponível");
  });

  it("retorna erro quando banco não está disponível mesmo com API ok", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify([{ vendaId: "V001", vendaData: "15/01/2026" }]),
    });
    const result = await syncVendas("2026-01-01", "2026-01-31");
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Banco de dados não disponível");
  });
});

describe("sync — getSyncStats (sem banco)", () => {
  it("retorna zeros quando banco não está disponível", async () => {
    const stats = await getSyncStats();
    expect(stats.vendas_raw).toBe(0);
    expect(stats.clientes).toBe(0);
    expect(stats.colaboradores).toBe(0);
    expect(stats.produtos).toBe(0);
    expect(stats.sync_logs).toBe(0);
  });
});

describe("sync — parseApiDate (via auditVendas)", () => {
  beforeEach(() => {
    process.env.API_BASE_URL = "https://api.example.com/vendas";
    process.env.API_UNIDADE_ID = "123";
    process.env.API_HASH = "test-hash";
  });

  it("aceita formato DD/MM/YYYY HH:mm", async () => {
    const mockVendas = [{ vendaId: "V001", vendaData: "25/12/2025 14:30", produto: "Corte" }];
    mockFetch.mockResolvedValueOnce({ ok: true, text: async () => JSON.stringify(mockVendas) });
    const result = await auditVendas("2025-12-01", "2025-12-31");
    expect(result.incoming?.invalid_date_rows).toBe(0);
  });

  it("aceita formato DD/MM/YYYY e não reporta data inválida", async () => {
    const mockVendas = [{ vendaId: "V001", vendaData: "25/12/2025", produto: "Corte" }];
    mockFetch.mockResolvedValueOnce({ ok: true, text: async () => JSON.stringify(mockVendas) });
    const result = await auditVendas("2025-12-01", "2025-12-31");
    expect(result.ok).toBe(true);
    // DD/MM/YYYY sem hora é válido (retorna 0 ou undefined pois sem erros)
    expect(result.incoming?.invalid_date_rows ?? 0).toBe(0);
  });
});
