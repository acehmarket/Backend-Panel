import React, { useEffect, useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';

interface OpenApiSpec {
  info: { title: string; version: string; description: string };
  paths: Record<
    string,
    Record<
      string,
      {
        tags?: string[];
        summary?: string;
        security?: unknown[];
      }
    >
  >;
}

export function SwaggerDocsPage() {
  const { token } = useAuth();
  const [spec, setSpec] = useState<OpenApiSpec | null>(null);
  const [selectedEndpoint, setSelectedEndpoint] = useState<{
    method: string;
    path: string;
    requiresAuth: boolean;
  }>({
    method: 'GET',
    path: '/health',
    requiresAuth: false,
  });
  const [requestBody, setRequestBody] = useState('{}');
  const [responseText, setResponseText] = useState<string>('');
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadSpec() {
      try {
        const res = await apiRequest<OpenApiSpec>('/openapi.json');
        if (active) setSpec(res);
      } catch (err) {
        console.error('Failed to load OpenAPI spec:', err);
      }
    }
    void loadSpec();
    return () => {
      active = false;
    };
  }, []);

  const endpoints = spec
    ? Object.entries(spec.paths).flatMap(([p, methods]) =>
        Object.entries(methods).map(([m, op]) => ({
          path: p,
          method: m.toUpperCase(),
          summary: op.summary ?? '',
          tag: op.tags?.[0] ?? 'General',
          requiresAuth: Boolean(op.security?.length),
        })),
      )
    : [];

  async function executeRequest() {
    setRunning(true);
    setResponseText('');
    try {
      const resolvedPath = selectedEndpoint.path.replace('{id}', 'usr_nadia');
      const needsBody = ['POST', 'PUT', 'PATCH'].includes(selectedEndpoint.method);
      const parsedBody = needsBody ? JSON.parse(requestBody || '{}') : undefined;
      const result = await apiRequest<unknown>(resolvedPath, {
        method: selectedEndpoint.method as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
        token,
        body: parsedBody,
      });
      setResponseText(JSON.stringify(result, null, 2));
    } catch (err) {
      setResponseText(
        JSON.stringify(
          { error: err instanceof Error ? err.message : 'Request failed' },
          null,
          2,
        ),
      );
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Dokumentasi REST API (Swagger / OpenAPI 3.0)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {spec?.info.description ??
              'Spesifikasi OpenAPI 3.0.3 untuk seluruh microservices backend.'}
          </p>
        </div>
        <a
          href="/api-docs"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
        >
          <span>Buka Swagger UI Penuh</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Endpoints Catalog */}
        <div className="lg:col-span-3 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {endpoints.map((ep) => {
            const active =
              selectedEndpoint.path === ep.path && selectedEndpoint.method === ep.method;
            const methodTone =
              ep.method === 'GET'
                ? 'text-emerald-700 dark:text-emerald-400'
                : ep.method === 'POST'
                  ? 'text-sky-700 dark:text-sky-400'
                  : ep.method === 'DELETE'
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-amber-700 dark:text-amber-400';

            return (
              <button
                key={`${ep.method}-${ep.path}`}
                type="button"
                onClick={() =>
                  setSelectedEndpoint({
                    method: ep.method,
                    path: ep.path,
                    requiresAuth: ep.requiresAuth,
                  })
                }
                className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                  active
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <span className={`text-xs font-mono font-bold w-14 shrink-0 ${methodTone}`}>
                      {ep.method}
                    </span>
                    <span className="text-xs font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                      /api/v1{ep.path}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {ep.tag} · {ep.summary}
                  </p>
                </div>
                {ep.requiresAuth && (
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">JWT</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Interactive Request Runner */}
        <div className="lg:col-span-2 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit sticky top-20">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Uji Endpoint Langsung</p>
            <p className="text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 mt-1">
              {selectedEndpoint.method} /api/v1{selectedEndpoint.path}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {selectedEndpoint.requiresAuth
                ? token
                  ? 'Menggunakan token JWT aktif dari sesi memori.'
                  : 'Membutuhkan Bearer JWT (masuk terlebih dahulu).'
                : 'Endpoint publik tanpa token.'}
            </p>
          </div>

          {['POST', 'PUT', 'PATCH'].includes(selectedEndpoint.method) && (
            <div>
              <label htmlFor="sw-body" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Request JSON Body
              </label>
              <textarea
                id="sw-body"
                rows={4}
                value={requestBody}
                onChange={(e) => setRequestBody(e.target.value)}
                className="w-full p-2.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
          )}

          <button
            type="button"
            disabled={running}
            onClick={() => void executeRequest()}
            className="w-full py-2 px-4 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? 'Menjalankan...' : 'Jalankan Permintaan'}</span>
          </button>

          {responseText && (
            <div>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Response Payload
              </p>
              <pre className="p-3 rounded-lg bg-slate-950 text-emerald-300 text-xs font-mono overflow-x-auto max-h-72">
                {responseText}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
