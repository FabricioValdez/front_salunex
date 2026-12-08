import "../../styles/general/Ordenes.css";
import { Search, Plus, Clock, AlertTriangle, ArrowUpRight, History, ArrowLeft } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import api from "../../services/api";

import PageContainer from "../../components/ui/PageContainer";
import Modal from "../../components/ui/Modal";
import FilterButton from "../../components/ui/FilterButton";
import FilterModal from "../../components/features/ordenes/FilterModal";
import SummaryCard from "../../components/ui/SummaryCard";
import SearchBar from "../../components/ui/SearchBar";

import OrdenList from "../../components/features/ordenes/OrdenList";
import OrdenDetail from "../../components/features/ordenes/OrdenDetail";
import OrdenForm from "../../components/features/ordenes/OrdenForm";

const Ordenes = () => {
  const location = useLocation();
  const [search, setSearch] = useState("");
  const [openFilter, setOpenFilter] = useState(false);
  const [ordenSeleccionada, setOrdenSeleccionada] = useState(null);

  const [isCreating, setIsCreating] = useState(location.state?.openModal || false);
  const [showHistory, setShowHistory] = useState(false);

  const [filtros, setFiltros] = useState({ estatus: "todos", desde: "", hasta: "" });
  const [ordenesPorSurtir, setOrdenesPorSurtir] = useState([]);
  const [ordenesPorRecibir, setOrdenesPorRecibir] = useState([]);
  const [historialOrdenes, setHistorialOrdenes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingHistorial, setLoadingHistorial] = useState(false);

  const fetchOrdenes = async () => {
    try {
      setLoading(true);
      const res = await api.get("/movimientos");
      const data = res.data;
      setOrdenesPorSurtir(data.por_surtir ? data.por_surtir.map((o) => ({ ...o, tipoFlujo: "surtir" })) : []);
      setOrdenesPorRecibir(data.por_recibir ? data.por_recibir.map((o) => ({ ...o, tipoFlujo: "recibir" })) : []);
    } catch (error) {
      console.error("Error cargando los movimientos:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchHistorial = async () => {
    try {
      setLoadingHistorial(true);
      const res = await api.get("/movimientos/historial");
      const lista = Array.isArray(res.data) ? res.data : [];
      setHistorialOrdenes(lista.map((o) => ({ ...o, tipoFlujo: "historial" })));
    } catch (error) {
      console.error("Error cargando el historial de órdenes:", error);
    } finally {
      setLoadingHistorial(false);
    }
  };

  useEffect(() => {
    fetchOrdenes();
    if (location.state?.openModal) {
      window.history.replaceState({}, document.title);
    }
  }, []);

  const handleAbrirHistorial = () => {
    setSearch("");
    setFiltros({ estatus: "todos", desde: "", hasta: "" });
    setOrdenSeleccionada(null);
    setShowHistory(true);
    fetchHistorial();
  };

  const handleVolverDeHistorial = () => {
    setSearch("");
    setFiltros({ estatus: "todos", desde: "", hasta: "" });
    setOrdenSeleccionada(null);
    setShowHistory(false);
  };

  const todasLasOrdenes = [...ordenesPorSurtir, ...ordenesPorRecibir];
  const baseLista = showHistory ? historialOrdenes : todasLasOrdenes;

  const ordenesFiltradas = baseLista.filter((orden) => {
    const q = search.toLowerCase();
    const matchSearch =
      String(orden.id).includes(search) ||
      String(orden.origen || "").toLowerCase().includes(q) ||
      String(orden.destino || "").toLowerCase().includes(q);
    const matchEstatus =
      filtros.estatus === "todos" ||
      String(orden.estatus || "").toLowerCase() === filtros.estatus.toLowerCase();
    const fechaOrden = new Date(orden.fecha);
    const matchDesde = !filtros.desde || fechaOrden >= new Date(filtros.desde);
    const matchHasta = !filtros.hasta || fechaOrden <= new Date(filtros.hasta);
    return matchSearch && matchEstatus && matchDesde && matchHasta;
  });

  const pendientesSurtir = ordenesPorSurtir.filter((o) => o.estatus === "Pendiente").length;
  const enCamino = todasLasOrdenes.filter((o) => o.estatus === "En Camino").length;
  const totalOrdenesActivas = todasLasOrdenes.length;

  const handleSuccess = () => {
    setIsCreating(false);
    setOrdenSeleccionada(null);
    fetchOrdenes();
    if (showHistory) {
      fetchHistorial();
    }
  };

  return (
    <>
      <Modal isOpen={openFilter} onClose={() => setOpenFilter(false)} title="Filtrar órdenes">
        <FilterModal filtros={filtros} setFiltros={setFiltros} onClose={() => setOpenFilter(false)} />
      </Modal>

      <PageContainer>
        {/* 1. VISTA DE CREACIÓN A PANTALLA COMPLETA */}
        {isCreating ? (
          <OrdenForm onSubmit={handleSuccess} onClose={() => setIsCreating(false)} />
        ) : ordenSeleccionada ? (
          /* 2. VISTA DE DETALLE DE ORDEN */
          <div className="ordenes-content full-screen-detail">
            <OrdenDetail
              orden={ordenSeleccionada}
              onClose={() => setOrdenSeleccionada(null)}
              onActionSuccess={handleSuccess}
            />
          </div>
        ) : showHistory ? (
          /* 3. VISTA DE HISTORIAL DE ÓRDENES */
          <>
            <div className="dashboard-title">
              <button
                type="button"
                onClick={handleVolverDeHistorial}
                style={{
                  background: "none",
                  border: "none",
                  color: "#6b7280",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  cursor: "pointer",
                  marginBottom: "8px",
                  fontWeight: 500,
                  padding: 0,
                }}
              >
                <ArrowLeft size={16} /> Volver a órdenes activas
              </button>
              <h1>Historial de Órdenes y Traspasos</h1>
              <p>Consulta las órdenes cerradas, completadas o finalizadas de tu ubicación.</p>
            </div>

            <div className="actions-bar">
              <SearchBar
                placeholder="Buscar ID, Origen, Destino..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <FilterButton onClick={() => setOpenFilter(true)} />
            </div>

            {loadingHistorial ? (
              <div className="text-center p-4">Cargando historial de órdenes...</div>
            ) : (
              <div className="ordenes-content one-column">
                <OrdenList
                  ordenes={ordenesFiltradas}
                  ordenSeleccionada={ordenSeleccionada}
                  onSelect={setOrdenSeleccionada}
                />
              </div>
            )}
          </>
        ) : (
          /* 4. VISTA PRINCIPAL (LISTADO Y TARJETAS) */
          <>
            <div className="dashboard-title">
              <h1>Órdenes y Traspasos entre Sucursales</h1>
              <p>Gestionar flujos de solicitudes de medicamentos, despacho y recepciones en tiempo real.</p>
            </div>

            <div className="summary-cards">
              <SummaryCard title="Por Surtir (Pendientes)" value={pendientesSurtir} icon={<Clock size={26} />} variant="blue" />
              <SummaryCard title="En Camino" value={enCamino} icon={<AlertTriangle size={26} />} variant="red" />
              <SummaryCard title="Total en Gestión" value={totalOrdenesActivas} icon={<ArrowUpRight size={26} />} variant="green" />
            </div>

            <div className="actions-bar">
              <SearchBar
                placeholder="Buscar ID, Origen, Destino..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <FilterButton onClick={() => setOpenFilter(true)} />
              <button
                type="button"
                className="secondary-btn"
                onClick={handleAbrirHistorial}
              >
                <History size={16} /> Historial
              </button>
              <button className="primary-btn" onClick={() => setIsCreating(true)}>
                <Plus size={16} /> Nueva Solicitud
              </button>
            </div>

            {loading ? (
              <div className="text-center p-4">Cargando flujos de inventario...</div>
            ) : (
              <div className="ordenes-content one-column">
                <OrdenList
                  ordenes={ordenesFiltradas}
                  ordenSeleccionada={ordenSeleccionada}
                  onSelect={setOrdenSeleccionada}
                />
              </div>
            )}
          </>
        )}
      </PageContainer>
    </>
  );
};

export default Ordenes;