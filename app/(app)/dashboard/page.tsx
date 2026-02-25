"use client";

import { Download, Plus } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis
} from "recharts";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, Button, Card, CardBody, CardHeader, Select } from "@/components/ui";
import {
  chartData,
  dashboardKpis,
  recentRegistrations,
  upcomingAppointments
} from "@/data/mocks/dashboard";
import styles from "./dashboard.module.css";

function toneClass(tone: "blue" | "green" | "orange" | "red") {
  if (tone === "blue") return styles.toneBlue;
  if (tone === "green") return styles.toneGreen;
  if (tone === "orange") return styles.toneOrange;
  return styles.toneRed;
}

export default function DashboardPage() {
  return (
    <div className={styles.grid}>
      <PageHeader
        breadcrumbs={["CoVet", "Operacao", "Dashboard"]}
        title="Painel Operacional"
        description="Visao consolidada de atendimento, comercial e caixa da unidade."
        actions={
          <>
            <Select
              id="dashboard-periodo"
              options={[
                { value: "today", label: "Hoje" },
                { value: "week", label: "Ultimos 7 dias" },
                { value: "month", label: "Mes atual" }
              ]}
            />
            <Button type="button" variant="secondary">
              <Download size={15} /> Exportar
            </Button>
            <Button type="button">
              <Plus size={15} /> Novo Agendamento
            </Button>
          </>
        }
      />

      <section className={styles.kpiGrid}>
        {dashboardKpis.map((kpi) => (
          <article key={kpi.id} className={`${styles.kpiTile} ${toneClass(kpi.tone)}`}>
            <p className={styles.kpiLabel}>{kpi.label}</p>
            <p className={styles.kpiValue}>{kpi.value}</p>
            <p className={styles.kpiDelta}>{kpi.delta}</p>
          </article>
        ))}
      </section>

      <section className={styles.contentGrid}>
        <Card>
          <CardHeader
            title="Atendimentos e faturamento"
            description="Comportamento semanal por dia."
          />
          <CardBody>
            <div className={styles.chartWrap}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="gradientAtendimento" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="10%" stopColor="#1f6fd8" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#1f6fd8" stopOpacity={0.04} />
                    </linearGradient>
                    <linearGradient id="gradientFaturamento" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="10%" stopColor="#0f9e60" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#0f9e60" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#e5eefc" strokeDasharray="4 4" />
                  <XAxis dataKey="day" tick={{ fill: "#6781a3", fontSize: 12 }} />
                  <YAxis tick={{ fill: "#6781a3", fontSize: 12 }} />
                  <RechartsTooltip />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="atendimentos"
                    name="Atendimentos"
                    stroke="#1f6fd8"
                    fill="url(#gradientAtendimento)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="faturamento"
                    name="Faturamento (R$)"
                    stroke="#0f9e60"
                    fill="url(#gradientFaturamento)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Proximos agendamentos"
            description="Fila operacional das proximas horas."
            actions={<Badge variant="blue">Hoje</Badge>}
          />
          <CardBody>
            <div className={styles.listStack}>
              {upcomingAppointments.map((appointment) => (
                <article key={appointment.id} className={styles.listItem}>
                  <div className={styles.linePrimary}>
                    <strong>{appointment.petName}</strong>
                    <Badge variant="gray">{appointment.time}</Badge>
                  </div>
                  <div className={styles.lineSecondary}>
                    <span>{appointment.tutorName}</span>
                    <span>|</span>
                    <span>{appointment.type}</span>
                  </div>
                  <div className={styles.lineSecondary}>{appointment.professional}</div>
                </article>
              ))}
            </div>
          </CardBody>
        </Card>
      </section>

      <section className={styles.contentGrid}>
        <Card>
          <CardHeader
            title="Ultimos cadastros"
            description="Clientes e pets incluidos recentemente."
          />
          <CardBody>
            <div className={styles.listStack}>
              {recentRegistrations.map((registration) => (
                <article key={registration.id} className={styles.listItem}>
                  <div className={styles.linePrimary}>
                    <strong>{registration.name}</strong>
                    <span>{registration.createdAt}</span>
                  </div>
                  <div className={styles.lineSecondary}>Pet: {registration.pet}</div>
                </article>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Resumo rapido"
            description="Visao de pendencias para equipe."
          />
          <CardBody>
            <div className={styles.listStack}>
              <article className={styles.listItem}>
                <div className={styles.linePrimary}>
                  <strong>11</strong>
                  <Badge variant="orange">Aguardando check-in</Badge>
                </div>
                <div className={styles.lineSecondary}>Agenda da manha em alta ocupacao</div>
              </article>
              <article className={styles.listItem}>
                <div className={styles.linePrimary}>
                  <strong>6</strong>
                  <Badge variant="red">Vacinas atrasadas</Badge>
                </div>
                <div className={styles.lineSecondary}>
                  Clientes aptos para contato de recall
                </div>
              </article>
              <article className={styles.listItem}>
                <div className={styles.linePrimary}>
                  <strong>3</strong>
                  <Badge variant="green">Orcamentos aprovados</Badge>
                </div>
                <div className={styles.lineSecondary}>
                  Pendentes de conversao para atendimento
                </div>
              </article>
            </div>
          </CardBody>
        </Card>
      </section>
    </div>
  );
}

