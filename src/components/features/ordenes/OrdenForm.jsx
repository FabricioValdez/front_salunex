import { useState, useEffect, useContext } from "react";
import { ArrowLeft, Trash2, Wand2, Plus } from "lucide-react";
import api from "../../../services/api";
import AuthContext from "../../../context/AuthContext";
import Button from "../../ui/Button";
import "./OrdenForm.css"; // Ajusta la ruta si tu CSS está en otra carpeta

const obtenerInfoStock = (prod) => {
  if (!prod) return null;

  const actual =
    prod.stock_actual ??
    prod.stock ??
    prod.existencia ??
    prod.cantidad_actual ??
    null;

  const disponibleOrigen =
    prod.stock_origen ??
    prod.disponible_origen ??
    prod.stock_proveedor ??
    null;

  let estado = prod.estado_stock ?? prod.estado ?? null;

  if (!estado && actual !== null) {
    const stockNum = Number(actual);
    const minimoNum = prod.stock_minimo != null ? Number(prod.stock_minimo) : null;
    if (minimoNum !== null && !Number.isNaN(minimoNum)) {
      if (stockNum <= minimoNum) estado = "bajo";
      else if (stockNum <= minimoNum * 1.5) estado = "medio";
      else estado = "normal";
    } else {
      estado = "normal";
    }
  }

  if (actual === null && !estado && disponibleOrigen === null) {
    return null;
  }

  return {
    actual: actual ?? "N/D",
    estado: estado || "normal",
    disponibleOrigen,
  };
};

const OrdenForm = ({ onSubmit, onClose }) => {
  const { user } = useContext(AuthContext);
  const [loading, setLoading] = useState(true);
  const [isAutoLoading, setIsAutoLoading] = useState(false);

  const [puntoOrigen, setPuntoOrigen] = useState(null);
  const [puntosInventarioDestino, setPuntosInventarioDestino] = useState([]);
  const [idOrigen, setIdOrigen] = useState("");

  const [productosDisponibles, setProductosDisponibles] = useState([]);
  const [filas, setFilas] = useState([]);

  useEffect(() => {
    const cargarDatosFormulario = async () => {
      try {
        const res = await api.get("/movimientos/datos-formulario");
        const miUbicacion = user?.ubicacion || res.data.punto_origen || null;
        setPuntoOrigen(miUbicacion);

        const proveedores = res.data.puntos_inventario || [];
        if (miUbicacion) {
          setPuntosInventarioDestino(proveedores.filter((p) => p.id !== miUbicacion.id));
        } else {
          setPuntosInventarioDestino(proveedores);
        }
      } catch (error) {
        console.error("Error cargando estructura", error);
      } finally {
        setLoading(false);
      }
    };
    cargarDatosFormulario();
  }, [user]);

  useEffect(() => {
    setFilas([]);
    if (!idOrigen) {
      setProductosDisponibles([]);
      return;
    }
    api
      .get(`/movimientos/productos-por-origen?id_origen=${idOrigen}`)
      .then((res) => setProductosDisponibles(res.data || []))
      .catch((err) => console.error(err));
  }, [idOrigen]);

  const agregarFilaManual = () => {
    setFilas((prev) => [
      ...prev,
      {
        id_temp: `${Date.now()}-${Math.random()}`,
        id_producto: "",
        precio: 0,
        cantidad: 1,
        info_stock: null,
      },
    ]);
  };

  const eliminarFila = (idTemp) => {
    setFilas((prev) => prev.filter((f) => f.id_temp !== idTemp));
  };

  const actualizarFila = (idTemp, campo, valor) => {
    setFilas((prev) =>
      prev.map((f) => {
        if (f.id_temp === idTemp) {
          let actualizacion = { [campo]: valor };
          if (campo === "id_producto") {
            const prod = productosDisponibles.find((p) => String(p.id) === String(valor));
            actualizacion.precio = prod ? prod.precio : 0;
            actualizacion.info_stock = prod ? obtenerInfoStock(prod) : null;
          }
          return { ...f, ...actualizacion };
        }
        return f;
      })
    );
  };

  const handleAutollenado = async () => {
    if (!idOrigen) {
      alert("Por favor, selecciona primero el Almacén Proveedor.");
      return;
    }
    setIsAutoLoading(true);
    try {
      const res = await api.get(`/movimientos/productos-stock-bajo?id_origen=${idOrigen}`);
      const criticos = res.data || [];

      if (criticos.length === 0) {
        alert("No hay productos con stock bajo o medio que requieran reabastecimiento.");
        return;
      }

      const nuevasFilas = criticos.map((c, index) => {
        const prodCatalogo = productosDisponibles.find((p) => String(p.id) === String(c.id));
        const info = obtenerInfoStock({ ...prodCatalogo, ...c }) || {
          actual: c.stock_actual,
          estado: c.estado_stock,
          disponibleOrigen: null,
        };

        return {
          id_temp: `${Date.now()}-${c.id}-${index}`,
          id_producto: String(c.id),
          precio: c.precio ?? prodCatalogo?.precio ?? 0,
          cantidad: c.cantidad_sugerida,
          info_stock: info,
        };
      });

      setFilas(nuevasFilas);
    } catch (error) {
      console.error(error);
      alert("Error al consultar el stock bajo.");
    } finally {
      setIsAutoLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const filasValidas = filas.filter((f) => f.id_producto && f.cantidad > 0);
    if (filasValidas.length === 0) {
      alert("Debe agregar al menos un producto válido.");
      return;
    }

    const payload = {
      id_origen: parseInt(idOrigen, 10),
      id_destino: puntoOrigen?.id,
      id_tipo_movimiento: 1,
      productos: filasValidas.map((f) => parseInt(f.id_producto, 10)),
      cantidades: filasValidas.map((f) => parseFloat(f.cantidad)),
    };

    try {
      await api.post("/movimientos", payload);
      onSubmit();
    } catch (error) {
      alert("Error: " + (error.response?.data?.error || "No se pudo procesar la orden"));
    }
  };

  const totalEstimado = filas.reduce(
    (acc, f) => acc + Number(f.precio || 0) * Number(f.cantidad || 0),
    0
  );

  if (loading) return <div className="text-center p-4">Cargando formulario...</div>;

  return (
    <div className="orden-full-container">
      <div className="orden-full-header">
        <div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              color: "#6b7280",
              display: "flex",
              alignItems: "center",
              gap: "5px",
              cursor: "pointer",
              marginBottom: "8px",
              fontWeight: 500,
              padding: 0,
            }}
          >
            <ArrowLeft size={16} /> Volver al listado
          </button>
          <h2>Crear Nueva Orden / Solicitud Multi-Producto</h2>
          <p>Selecciona el almacén proveedor y agrega los medicamentos que requieres.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="orden-grid-origen">
          <div>
            <label className="orden-fila-label">Punto que va a Proveer / Surtir (Origen) *</label>
            <select
              className="orden-input"
              value={idOrigen}
              onChange={(e) => setIdOrigen(e.target.value)}
              required
            >
              <option value="">-- Seleccione el punto proveedor --</option>
              {puntosInventarioDestino.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} [{p.tipo}]
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="orden-fila-label">Farmacia / Almacén Recibidor (Destino - Tú)</label>
            <input
              className="orden-input"
              type="text"
              value={
                puntoOrigen
                  ? `${puntoOrigen.nombre} [${puntoOrigen.tipo}]`
                  : "Sin ubicación asignada"
              }
              disabled
              readOnly
            />
          </div>
        </div>

        <div className="orden-productos-section">
          <div className="orden-productos-header">
            <h3>Productos a Solicitar</h3>
            <button
              type="button"
              className="btn-magia"
              onClick={handleAutollenado}
              disabled={!idOrigen || isAutoLoading}
            >
              <Wand2 size={16} />{" "}
              {isAutoLoading ? "Calculando..." : "Auto-llenar con Stock Bajo / Medio"}
            </button>
          </div>

          {filas.map((fila) => (
            <div key={fila.id_temp} className="orden-fila-producto">
              <div>
                <label className="orden-fila-label">Medicamento</label>
                <select
                  className="orden-input"
                  value={fila.id_producto}
                  onChange={(e) => actualizarFila(fila.id_temp, "id_producto", e.target.value)}
                  required
                  disabled={!idOrigen}
                >
                  <option value="">
                    {idOrigen
                      ? "-- Seleccione un medicamento --"
                      : "-- Seleccione un proveedor primero --"}
                  </option>
                  {productosDisponibles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} (Precio: ${p.precio})
                    </option>
                  ))}
                </select>

                {fila.info_stock && (
                  <small className="orden-fila-stock">
                    <span>
                      Stock en tu farmacia: <strong>{fila.info_stock.actual} pz</strong>
                    </span>
                    {fila.info_stock.disponibleOrigen != null && (
                      <span>
                        • Disponible en origen: <strong>{fila.info_stock.disponibleOrigen} pz</strong>
                      </span>
                    )}
                    {fila.info_stock.estado && (
                      <span
                        className={`badge-alerta-stock ${String(
                          fila.info_stock.estado
                        ).toLowerCase()}`}
                      >
                        {fila.info_stock.estado}
                      </span>
                    )}
                  </small>
                )}
              </div>

              <div>
                <label className="orden-fila-label">Cantidad</label>
                <input
                  className="orden-input"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={fila.cantidad}
                  onChange={(e) => actualizarFila(fila.id_temp, "cantidad", e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="orden-fila-label" style={{ textAlign: "right" }}>
                  Subtotal
                </label>
                <div className="orden-fila-centrada">
                  <strong>
                    ${(Number(fila.precio || 0) * Number(fila.cantidad || 0)).toLocaleString()}
                  </strong>
                </div>
              </div>

              <div>
                <label className="orden-fila-label" style={{ visibility: "hidden" }}>
                  Borrar
                </label>
                <div className="orden-fila-centrada">
                  <button
                    type="button"
                    onClick={() => eliminarFila(fila.id_temp)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#ef4444",
                      cursor: filas.length === 1 ? "not-allowed" : "pointer",
                      opacity: filas.length === 1 ? 0.3 : 1,
                      padding: "4px",
                    }}
                    disabled={filas.length === 1}
                  >
                    <Trash2 size={20} />
                  </button>
                </div>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={agregarFilaManual}
            style={{
              background: "none",
              border: "none",
              color: "#3b82f6",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              fontWeight: 500,
              padding: "12px 0",
            }}
          >
            <Plus size={16} /> Agregar otra fila manualmente
          </button>
        </div>

        <div className="orden-totales">
          <span className="orden-total-texto">Total Estimado:</span>
          <span className="orden-total-monto">${totalEstimado.toLocaleString()} MXN</span>
          <div style={{ marginLeft: "24px", display: "flex", gap: "12px" }}>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary">
              Generar e Iniciar Solicitud
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default OrdenForm;