import { Navigate, useParams } from "react-router-dom";

// El historial de un paciente ahora vive dentro del cabinet de "Historial de medidas".
// Esta ruta se conserva para que los enlaces viejos sigan funcionando.
const HistoryMeasures = () => {
  const { patientId } = useParams();
  return <Navigate to={`/history-measure-list?p=${patientId}`} replace />;
};

export default HistoryMeasures;
