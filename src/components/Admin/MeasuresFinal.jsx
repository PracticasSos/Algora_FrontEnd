import { useState, useEffect } from "react";
import { supabase } from "../../api/supabase";
import {
  Box, Button, FormControl, Input, Textarea, RadioGroup, Radio, Stack, Checkbox, Text,
  useColorModeValue, HStack, useToast, Alert, AlertIcon, Flex, Collapse, SimpleGrid, useBreakpointValue,
} from "@chakra-ui/react";
import { useNavigate, useParams } from "react-router-dom";
import { Eye, Sparkles, ScanLine, Search as SearchIcon, Stamp, Users } from 'lucide-react';
import SmartHeader from "../header/SmartHeader";
import SignatureSlip from "./SignatureSlip";
import ScanRxModal from "./ScanRxModal";

const ACCENT = '#00A88E';
const INK = '#16231F';
const RED = '#D64545';
const AMBER = '#F2C94C';
const BRASS = '#C9B26B';
const MANILA = '#EADFB8';
const FONT_HEAD = "'Bricolage Grotesque', 'Segoe UI', system-ui, sans-serif";
const FONT_NUM = "'DM Mono', ui-monospace, Menlo, monospace";
const LINE = 'rgba(22,35,31,0.22)';

const useFonts = () => {
  useEffect(() => {
    if (document.getElementById('algora-home-fonts')) return;
    const l = document.createElement('link');
    l.id = 'algora-home-fonts';
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,800&family=DM+Mono:wght@400;500&family=Caveat:wght@500;700&display=swap';
    document.head.appendChild(l);
  }, []);
};

const folderNo = (id) => `N.º ${String(id).padStart(6, '0')}`;
const initialsOf = (p) => `${(p?.pt_firstname || '').trim()[0] || ''}${(p?.pt_lastname || '').trim()[0] || ''}`.toUpperCase();

// Puntos al estilo de las láminas de Ishihara (solo decoración junto a "Percepción de colores")
const ISHIHARA = (() => {
  const cols = ['#E07A5F', '#81B29A', '#F2CC8F', '#C8553D', '#6A994E', '#E9B44C'];
  const dots = [];
  for (let i = 0; i < 70; i++) {
    const a = i * 2.39996;
    const r = 27 * Math.sqrt((i + 0.5) / 70);
    dots.push({ x: 32 + r * Math.cos(a), y: 32 + r * Math.sin(a), s: 2 + ((i * 7) % 4) * 0.55, c: cols[(i * 5) % cols.length] });
  }
  return dots;
})();

const SectionHead = ({ title, hint, right, compactMb }) => (
  <Flex align="flex-end" justify="space-between" gap={3} mb={compactMb ? { base: 5, lg: 0 } : { base: 5, lg: 2 }} wrap="wrap">
    <Box>
      <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize={{ base: '22px', md: '28px', lg: '22px' }} letterSpacing="-0.02em" lineHeight="1.1">{title}</Text>
      {hint && <Text fontSize="14px" color="#5B6763" mt={1} display={{ base: 'block', lg: 'none' }}>{hint}</Text>}
    </Box>
    {right}
  </Flex>
);

const Rule = () => <Box display={{ base: 'block', lg: 'none' }} borderTop="1px dashed" borderColor="rgba(22,35,31,0.25)" my={9} />;

const checkSx = { ".chakra-checkbox__control": { borderColor: "rgba(22,35,31,0.55)", bg: "#fff" }, ".chakra-checkbox__control[data-checked]": { bg: ACCENT, borderColor: ACCENT } };
const radioSx = {
  ".chakra-radio__control": { borderWidth: "2px", borderStyle: "solid", borderColor: "rgba(22,35,31,0.6) !important", bg: "#fff" },
  ".chakra-radio__control[data-checked]": { borderColor: `${ACCENT} !important`, bg: ACCENT },
};


// Líneas estándar de la carta Jaeger, de más fina (J1) a más gruesa (J20).
// El doctor elige hasta qué línea pudo leer el paciente, en vez de un simple
// aprobado/no aprobado — así queda un dato clínico real, no solo binario.
const JAEGER_LINES = ["J1", "J2", "J3", "J4", "J5", "J6", "J7"];
// Umbral clínico común: J1-J5 se considera visión cercana funcional para
// lectura normal. Se usa solo para completar el campo "Aprobado/No Aprobado"
// que ya usa el certificado, sin pedirle al doctor llenarlo dos veces.
const deriveNearVisionApproval = (line) => {
  if (!line) return "";
  const n = parseInt(line.replace("J", ""), 10);
  if (isNaN(n)) return "";
  return n <= 5 ? "Aprobado" : "No Aprobado";
};

const STORAGE_KEY = 'measuresFinalFormData';

const defaultInitialState = {
  patient_id: "",
  sphere_right: "",
  cylinder_right: "",
  axis_right: "",
  prism_right: "",
  add_right: "",
  av_vl_right: "",
  av_vp_right: "",
  dnp_right: "",
  alt_right: "",
  sphere_left: "",
  cylinder_left: "",
  axis_left: "",
  prism_left: "",
  add_left: "",
  av_vl_left: "",
  av_vp_left: "",
  dnp_left: "",
  alt_left: "",
  diagnosis: "",
  near_vision: "",
  near_vision_line: "",
  needs_lenses_near: false,
  far_vision: "",
  needs_lenses_far: false,
  color_perception: null,
  color_issues: "",
  informed_consent: false,
  informed_consent_signature: "",
  clinical_history_consent: false,
  created_at: ""
};

const getInitialFormData = () => {
  const savedData = sessionStorage.getItem(STORAGE_KEY);
  if (savedData) {
    try {
      return JSON.parse(savedData);
    } catch (e) {
      console.error("Error al parsear datos de sessionStorage", e);
      sessionStorage.removeItem(STORAGE_KEY);
      return defaultInitialState;
    }
  }
  return defaultInitialState;
};

const MeasuresFinal = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { id } = useParams();

  const [formData, setFormData] = useState(getInitialFormData);
  const [patients, setPatients] = useState([]);
  const [filteredPatients, setFilteredPatients] = useState([]);
  const [searchTermPatients, setSearchTermPatients] = useState("");
  const [showColorIssuesInput, setShowColorIssuesInput] = useState(
    () => !!getInitialFormData().color_issues
  );
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [lastSavedPatientId, setLastSavedPatientId] = useState(null);
  const [showConsentText, setShowConsentText] = useState(false);
  const [stamped, setStamped] = useState(false);
  const [sigKey, setSigKey] = useState(0); // cambia para vaciar el talón de firma al reiniciar el formulario
  useFonts();

  const measureFields = [
    { label: "Esfera", key: "sphere" },
    { label: "Cilindro", key: "cylinder" },
    { label: "Eje", key: "axis" },
    { label: "Prisma", key: "prism" },
    { label: "ADD", key: "add" },
    { label: "AV VL", key: "av_vl" },
    { label: "AV VP", key: "av_vp" },
    { label: "DNP", key: "dnp" },
    { label: "ALT", key: "alt" },
  ];

  useEffect(() => {
    if (JSON.stringify(formData) !== JSON.stringify(defaultInitialState)) {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(formData));
    }
  }, [formData]);

  // Si la URL trae un paciente específico (ej. vienes de "Guardar y Continuar
  // a Medidas") y es DISTINTO al que hay en el formulario, siempre se
  // prioriza el de la URL y se empieza en limpio. Antes, si quedaba un
  // patient_id viejo pegado de una sesión anterior sin guardar, este bloqueo
  // nunca dejaba entrar al paciente nuevo — ese era el bug.
  useEffect(() => {
    if (id && patients.length > 0 && String(formData.patient_id) !== String(id)) {
      const found = patients.find(p => String(p.id) === String(id));
      if (found) {
        setFormData({ ...defaultInitialState, patient_id: found.id });
        setSigKey((k) => k + 1);
        setSearchTermPatients(`${found.pt_firstname} ${found.pt_lastname}`);
        setFilteredPatients([]);
        setShowColorIssuesInput(false);
      }
    }
  }, [id, patients]);

  useEffect(() => {
    fetchData('patients', data => {
      setPatients(data);
      setFilteredPatients(data);

      if (id) return; // si hay id en la URL, lo maneja el efecto de arriba

      const currentPatientId = getInitialFormData().patient_id;
      if (currentPatientId) {
        const found = data.find(p => String(p.id) === String(currentPatientId));
        if (found) {
          setSearchTermPatients(`${found.pt_firstname} ${found.pt_lastname}`);
          setFilteredPatients([]);
        }
      }
    });
  }, []);

  const fetchData = async (table, setter) => {
    try {
      const { data, error } = await supabase.from(table).select("*");
      if (error) throw error;
      setter(data);
    } catch (err) {
      console.error(`Error fetching ${table}:`, err);
      setError(`Error al obtener los datos de ${table}`);
      toast({
        title: "Error",
        description: `No se pudieron obtener los datos de ${table}.`,
        status: "error",
        variant: "left-accent",
        duration: 5000,
        isClosable: true,
        containerStyle: { borderRadius: "14px", overflow: "hidden" },
      });
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSearchPatients = (e) => {
    const searchTerm = e.target.value.toLowerCase();
    setSearchTermPatients(searchTerm);
    setFilteredPatients(
      patients.filter((patient) => {
        const fullname = `${patient.pt_firstname} ${patient.pt_lastname}`.toLowerCase();
        return fullname.includes(searchTerm) || patient.pt_ci?.toLowerCase().includes(searchTerm);
      })
    );
  };

  const handlePatientSelect = (patient) => {
    // Cambiar de paciente a mano también empieza en limpio, para no
    // arrastrar medidas de la persona anterior por accidente.
    setFormData({ ...defaultInitialState, patient_id: patient.id });
    setSigKey((k) => k + 1);
    setSearchTermPatients(`${patient.pt_firstname} ${patient.pt_lastname}`);
    setFilteredPatients([]);
    setShowColorIssuesInput(false);
  };

  // Aplica los valores ya revisados/corregidos del modal de escaneo a la
  // tabla principal. Solo llena los campos que el optómetra dejó con datos;
  // si un campo del escaneo viene vacío, no borra lo que ya había escrito.
  const handleApplyScan = (scannedGrid) => {
    setFormData((prev) => {
      const updated = { ...prev };
      Object.entries(scannedGrid).forEach(([key, value]) => {
        if (value !== "") updated[key] = value;
      });
      return updated;
    });
    toast({
      title: "Valores aplicados",
      description: "Revisa la tabla una vez más antes de guardar.",
      status: "info",
      variant: "left-accent",
      duration: 4000,
      isClosable: true,
      containerStyle: { borderRadius: "14px", overflow: "hidden" },
    });
  };

  const handleNearVisionLineChange = (line) => {
    setFormData(prev => ({
      ...prev,
      near_vision_line: line,
      near_vision: deriveNearVisionApproval(line),
    }));
  };

  // Sugerencia automática de diagnóstico basada en reglas ópticas estándar
  // (sin IA de pago ni servicio externo — gratis e instantáneo). El doctor
  // siempre puede editar o borrar el texto sugerido.
  const suggestDiagnosis = () => {
    const parseVal = (v) => {
      if (v === undefined || v === null || v === "") return 0;
      const n = parseFloat(String(v).replace(",", "."));
      return isNaN(n) ? 0 : n;
    };
    const sphereR = parseVal(formData.sphere_right);
    const sphereL = parseVal(formData.sphere_left);
    const cylR = parseVal(formData.cylinder_right);
    const cylL = parseVal(formData.cylinder_left);

    const describeEye = (sphere, cyl) => {
      const parts = [];
      if (sphere <= -0.25) {
        parts.push(sphere <= -6 ? "Miopía alta" : sphere <= -3 ? "Miopía moderada" : "Miopía leve");
      } else if (sphere >= 0.25) {
        parts.push(sphere >= 5 ? "Hipermetropía alta" : sphere >= 2 ? "Hipermetropía moderada" : "Hipermetropía leve");
      }
      if (Math.abs(cyl) >= 0.25) parts.push("Astigmatismo");
      return parts.length ? parts.join(" y ") : "Emetropía";
    };

    const odDiagnosis = describeEye(sphereR, cylR);
    const oiDiagnosis = describeEye(sphereL, cylL);

    let text;
    if (odDiagnosis === "Emetropía" && oiDiagnosis === "Emetropía") {
      text = "Paciente presenta Emetropía en ambos ojos. Se recomienda control anual.";
    } else if (odDiagnosis === oiDiagnosis) {
      text = `Paciente presenta ${odDiagnosis} en ambos ojos. Se recomienda uso de corrección óptica y control periódico.`;
    } else {
      text = `Ojo derecho (O.D): ${odDiagnosis}. Ojo izquierdo (O.I): ${oiDiagnosis}. Se recomienda uso de corrección óptica y control periódico.`;
    }

    setFormData(prev => ({ ...prev, diagnosis: text }));
    toast({
      title: "Sugerencia generada",
      description: "Revísala y ajústala según tu criterio profesional.",
      status: "info",
      variant: "left-accent",
      duration: 4000,
      isClosable: true,
      containerStyle: { borderRadius: "14px", overflow: "hidden" },
    });
  };

  const handleSubmit = async () => {
    if (isSaving) return; // bloqueo real contra doble guardado
    if (!formData.patient_id) {
      toast({
        title: "Falta seleccionar paciente",
        description: "Busca y selecciona un paciente antes de guardar.",
        status: "warning",
        variant: "left-accent",
        duration: 5000,
        isClosable: true,
        containerStyle: { borderRadius: "14px", overflow: "hidden" },
      });
      return;
    }
    if (!formData.informed_consent || !formData.informed_consent_signature) {
      toast({
        title: "Falta el consentimiento informado",
        description: "El paciente debe aceptar y firmar el consentimiento informado antes de guardar.",
        status: "warning",
        variant: "left-accent",
        duration: 5000,
        isClosable: true,
        containerStyle: { borderRadius: "14px", overflow: "hidden" },
      });
      return;
    }

    setIsSaving(true);
    const newFormData = { ...formData, created_at: new Date().toISOString() };

    try {
      const { data, error } = await supabase.from("rx_final").insert([newFormData]);
      if (error) throw error;

      // Marcar al paciente como "atendido hoy" para que aparezca primero en
      // la Lista de Pacientes — se actualiza tanto la fecha (date) como la
      // marca de tiempo exacta. Si esto falla, ahora sí se avisa (antes
      // fallaba en silencio y nadie se enteraba).
      const todayStr = new Date().toISOString().slice(0, 10);
      const { error: patientUpdateError } = await supabase
        .from("patients")
        .update({
          date: todayStr,
          last_visit_at: new Date().toISOString(),
        })
        .eq("id", formData.patient_id);

      if (patientUpdateError) {
        console.error("Error actualizando la fecha del paciente:", patientUpdateError);
        toast({
          title: "Medida guardada, pero...",
          description: "No se pudo actualizar la fecha del paciente en la lista. Avísale al soporte técnico.",
          status: "warning",
          variant: "left-accent",
          duration: 6000,
          isClosable: true,
          containerStyle: { borderRadius: "14px", overflow: "hidden" },
        });
      }

      toast({
        title: "¡Medidas registradas!",
        description: "Se guardaron correctamente.",
        status: "success",
        variant: "left-accent",
        duration: 4000,
        isClosable: true,
        containerStyle: { borderRadius: "14px", overflow: "hidden" },
      });

      // Se guarda aparte quién fue el paciente atendido, ANTES de limpiar el
      // formulario — así "Realizar Venta" lo sigue teniendo disponible
      // aunque el resto de los campos ya se hayan reiniciado.
      setLastSavedPatientId(formData.patient_id);
      setStamped(true);
      setTimeout(() => setStamped(false), 1800);

      sessionStorage.removeItem(STORAGE_KEY);
      setFormData(defaultInitialState);
      setSigKey((k) => k + 1);
      setSearchTermPatients("");
      setShowColorIssuesInput(false);
    } catch (err) {
      console.error("Error al registrar medidas:", err.message);
      toast({
        title: "Error",
        description: "Hubo un error al registrar las medidas.",
        status: "error",
        variant: "left-accent",
        duration: 5000,
        isClosable: true,
        containerStyle: { borderRadius: "14px", overflow: "hidden" },
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleNavigate = (route = null) => {
    if (route) {
      navigate(route);
      return;
    }
    navigate('/admin');
  };

  const moduleSpecificButton = null;

  // ---- Colores: conviven con el fondo de la app; carpeta y papel se adaptan al modo ----
  const FOLDER = useColorModeValue('#00A88E', '#0B8573');
  const FOLDER_DEEP = useColorModeValue('#007F6B', '#06564A');
  const PAPER = useColorModeValue('#FBFBF7', '#F1EFE6');
  const rings = useColorModeValue('rgba(0,168,142,0.11)', 'rgba(0,168,142,0.10)');
  const glow = useColorModeValue('rgba(0,168,142,0.10)', 'rgba(0,168,142,0.12)');
  const compact = !!useBreakpointValue({ base: false, lg: true }); // escritorio: todo en una sola pantalla

  const selectedPatient = patients.find(p => String(p.id) === String(formData.patient_id));

  const ruled = {
    backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 31px, rgba(96,140,190,0.35) 31px 32px)',
    lineHeight: '32px',
  };

  const stampKey = {
    h: { base: '56px', lg: '46px' }, px: 7, bg: FOLDER, color: 'white', borderRadius: '10px', border: '2px solid', borderColor: FOLDER_DEEP,
    boxShadow: `0 5px 0 ${FOLDER_DEEP}`, fontFamily: FONT_HEAD, fontWeight: 800, letterSpacing: '-0.01em',
    transform: 'rotate(-1deg)', transition: 'transform .08s, box-shadow .08s',
    _hover: { bg: FOLDER, filter: 'brightness(1.07)' },
    _active: { transform: 'translateY(4px) rotate(-1deg)', boxShadow: `0 1px 0 ${FOLDER_DEEP}` },
    _focusVisible: { boxShadow: `0 5px 0 ${FOLDER_DEEP}, 0 0 0 3px ${AMBER}` },
  };

  const side = (eye) => (eye === 'OD' ? 'right' : 'left');
  const today = new Date().toLocaleDateString('es-EC', { day: '2-digit', month: 'long', year: 'numeric' });
  const patientName = selectedPatient ? `${selectedPatient.pt_firstname} ${selectedPatient.pt_lastname}` : '';
  const hasAge = selectedPatient && selectedPatient.pt_age !== null && selectedPatient.pt_age !== undefined && selectedPatient.pt_age !== '';

  const cellInput = (name, size = 'lg') => (
    <Input
      name={name} value={formData[name] || ""} onChange={handleChange} aria-label={name}
      variant="unstyled" textAlign="center" color={INK} borderRadius={0}
      h={size === 'lg' ? { base: '66px', lg: '46px' } : '48px'} fontFamily={FONT_NUM} fontSize={size === 'lg' ? { base: '22px', lg: '19px' } : '18px'}
      _focus={{ bg: 'rgba(0,168,142,0.12)', boxShadow: `inset 0 -3px 0 ${ACCENT}` }}
    />
  );

  const outlineBtn = { variant: 'outline', borderColor: 'rgba(22,35,31,0.35)', color: INK, _hover: { bg: 'rgba(0,0,0,0.05)' } };

  return (
    <Box minHeight={{ base: "100vh", lg: "calc(100vh - 64px)" }} display="flex" flexDirection="column">
      <SmartHeader moduleSpecificButton={moduleSpecificButton} />

      <Box
        flex="1" display="flex" flexDirection="column"
        py={{ base: 4, md: 6, lg: 2 }} px={{ base: 2, md: 4 }}
        backgroundImage={`radial-gradient(ellipse 60% 50% at 88% 0%, ${glow}, transparent 70%), repeating-radial-gradient(circle at 88% -6%, transparent 0 62px, ${rings} 62px 63px)`}
        backgroundAttachment="fixed"
      >
        <style>{`
          @keyframes stampIn { 0% { transform: scale(2.4) rotate(-22deg); opacity: 0; } 60% { transform: scale(0.94) rotate(-12deg); opacity: 1; } 100% { transform: scale(1) rotate(-12deg); opacity: 1; } }
          @media (prefers-reduced-motion: reduce) { .stamp-anim { animation: none !important; } }
        `}</style>

        <Box maxW="1360px" w="100%" mx="auto" flex="1" display="flex" flexDirection="column">
          {error && (
            <Alert status="error" mb={4} borderRadius="12px"><AlertIcon />{error}</Alert>
          )}

          <Flex justify="space-between" align="center" mb={4} wrap="wrap" gap={2} display={{ base: 'flex', lg: 'none' }}>
            <Button size="sm" variant="ghost" leftIcon={<Users size={16} />} onClick={() => handleNavigate('/list-patients')}>Ver pacientes</Button>
            <Text fontSize="13px" opacity={0.7}>{today}</Text>
          </Flex>

          <Box position="relative" pt="40px" flex="1" display="flex" flexDirection="column">
            <Flex position="absolute" top={0} left="26px" h="40px" px={5} align="center" bg={FOLDER} color="white" borderTopRadius="14px" fontFamily={FONT_HEAD} fontWeight={800} fontSize="15px">
              {selectedPatient ? `Examen · ${folderNo(selectedPatient.id)}` : 'Examen nuevo'}
            </Flex>
            {/* Escritorio: acciones sobre la mesa, a la altura de la pestaña */}
            <Flex position="absolute" top={0} right={0} h="40px" align="center" gap={4} display={{ base: 'none', lg: 'flex' }}>
              <Text fontSize="13px" opacity={0.7}>{today}</Text>
              <Button size="sm" variant="ghost" leftIcon={<Users size={16} />} onClick={() => handleNavigate('/list-patients')}>Ver pacientes</Button>
            </Flex>

            <Box flex="1" display="flex" bg={FOLDER} borderRadius="4px 20px 20px 20px" p={{ base: 2, md: 3 }} boxShadow="0 30px 60px -28px rgba(0,0,0,0.6)">
              <Box
                as="form" position="relative" bg={PAPER} color={INK} borderRadius="10px" flex="1" minW={0}
                px={{ base: 5, md: 14, lg: 8 }} pt={{ base: 8, md: 12, lg: 5 }} pb={{ base: 6, md: 10, lg: 4 }}
                display={{ base: 'flex', lg: 'grid' }} flexDirection="column"
                gridTemplateColumns={{ lg: 'minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 1fr)' }}
                gridTemplateRows={{ lg: 'auto auto minmax(96px, 1fr) auto' }}
                columnGap={{ lg: '28px' }} rowGap={{ lg: '12px' }}
                onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}
              >
                {/* Clip */}
                <Box position="absolute" top="-16px" left={{ base: 'auto', md: '44%' }} right={{ base: '40px', md: 'auto' }} aria-hidden="true">
                  <svg width="30" height="74" viewBox="0 0 30 74" fill="none" stroke="#8D9692" strokeWidth="3" strokeLinecap="round"><path d="M9 20V56a6 6 0 0012 0V12a9 9 0 00-18 0v46a14 14 0 0028 0V24" /></svg>
                </Box>

                {/* ---------- Título + paciente ---------- */}
                <Flex gridColumn={{ lg: '1 / -1' }} gridRow={{ lg: 1 }} direction={{ base: 'column', lg: 'row' }} align={{ lg: 'center' }} gap={{ base: 0, lg: 6 }}>
                  <Box flexShrink={0}>
                    <SectionHead title="Registrar medidas" hint="Busca al paciente, completa la refracción y el diagnóstico." compactMb />
                  </Box>
                  <FormControl id="patient-search" position="relative" flex={{ lg: '0 1 440px' }} minW={0}>
                    <Text fontSize="13px" color="#5B6763" mb="4px" display={{ base: 'block', lg: 'none' }}>Paciente</Text>
                    <Box p="5px" borderRadius="6px" bg={BRASS} boxShadow="inset 0 1px 0 rgba(255,255,255,0.45), 0 2px 4px rgba(0,0,0,0.25)">
                      <Flex align="center" bg="#F6EFD9" borderRadius="3px" px={4} h={{ base: '54px', lg: '44px' }} gap={3}>
                        <SearchIcon size={18} color="#7A6E4A" />
                        <Input
                          type="text" placeholder="Buscar paciente: nombre o cédula" value={searchTermPatients} onChange={handleSearchPatients}
                          variant="unstyled" color={INK} fontSize={{ base: '20px', lg: '17px' }} fontFamily={FONT_HEAD} fontWeight={500}
                          _placeholder={{ color: 'rgba(22,35,31,0.4)' }}
                        />
                      </Flex>
                    </Box>
                    {searchTermPatients && filteredPatients.length > 0 && (
                      <Box position="absolute" w="100%" zIndex={10} mt={2} maxH="260px" overflowY="auto" bg="#FFFFFF" borderRadius="8px" border="1px solid rgba(22,35,31,0.2)" boxShadow="0 18px 30px -12px rgba(0,0,0,0.35)">
                        {filteredPatients.map((patient) => (
                          <Flex
                            key={patient.id} as="button" type="button" w="100%" textAlign="left" px={4} py={3} align="center" gap={3}
                            borderBottom="1px solid rgba(22,35,31,0.1)" _hover={{ bg: 'rgba(0,168,142,0.1)' }} onClick={() => handlePatientSelect(patient)}
                          >
                            <Flex boxSize="36px" flexShrink={0} align="center" justify="center" borderRadius="8px" bg="rgba(22,35,31,0.08)" fontFamily={FONT_HEAD} fontWeight={800}>{initialsOf(patient) || '··'}</Flex>
                            <Text fontWeight={500} fontSize="17px" flex="1" noOfLines={1}>{patient.pt_firstname} {patient.pt_lastname}</Text>
                            <Text fontFamily={FONT_NUM} fontSize="14px" color="#5B6763">{patient.pt_ci}</Text>
                          </Flex>
                        ))}
                      </Box>
                    )}
                  </FormControl>

                  {selectedPatient && (
                    <Flex mt={{ base: 5, lg: 0 }} p={{ base: 4, lg: 2 }} pr={{ lg: 3 }} gap={4} align="center" flex={{ lg: 1 }} minW={0} bg={MANILA} borderRadius="3px 12px 12px 12px" borderLeft="6px solid" borderLeftColor={FOLDER}>
                      <Flex boxSize={{ base: '52px', md: '64px', lg: '44px' }} flexShrink={0} align="center" justify="center" borderRadius="10px" bg="rgba(22,35,31,0.08)" fontFamily={FONT_HEAD} fontWeight={800} fontSize={{ base: '22px', md: '26px', lg: '19px' }}>{initialsOf(selectedPatient) || '··'}</Flex>
                      <Box flex="1" minW={0}>
                        <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize={{ base: '22px', md: '30px', lg: '21px' }} letterSpacing="-0.02em" lineHeight="1.1" noOfLines={{ base: 2, lg: 1 }}>{patientName}</Text>
                        <Text fontFamily={FONT_NUM} fontSize={{ base: '14px', lg: '12px' }} color="#5B6763" noOfLines={1}>
                          C.I. {selectedPatient.pt_ci || '—'}{selectedPatient.pt_phone ? ` · ${selectedPatient.pt_phone}` : ''}
                        </Text>
                      </Box>
                      {hasAge && (
                        <Flex boxSize={{ base: '58px', lg: '46px' }} flexShrink={0} borderRadius="full" bg={ACCENT} color="white" direction="column" align="center" justify="center" lineHeight="1">
                          <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize={{ base: '22px', lg: '18px' }}>{selectedPatient.pt_age}</Text>
                          <Text fontSize="9px">años</Text>
                        </Flex>
                      )}
                    </Flex>
                  )}
                </Flex>

                <Rule />

                {/* ---------- Refracción ---------- */}
                <Box gridColumn={{ lg: '1 / -1' }} gridRow={{ lg: 2 }} minW={0}>
                  <SectionHead
                    title="Refracción · Rx final"
                    hint="OD es el ojo derecho y OI el izquierdo."
                    right={
                      <Button {...outlineBtn} h={{ base: '44px', lg: '36px' }} size={{ lg: 'sm' }} leftIcon={<ScanLine size={16} />} onClick={() => setIsScanOpen(true)}>
                        Escanear receta
                      </Button>
                    }
                  />

                  {/* Escritorio: rejilla como de talonario */}
                  <Box display={{ base: 'none', lg: 'block' }}>
                    <Box bg="#FFFFFF" border="2px solid rgba(22,35,31,0.55)" borderRadius="10px" overflow="hidden">
                      <Box display="grid" gridTemplateColumns="96px repeat(9, minmax(0, 1fr))">
                        <Box bg="rgba(0,168,142,0.10)" borderBottom="2px solid rgba(22,35,31,0.55)" />
                        {measureFields.map(({ label, key }) => (
                          <Flex key={key} h="30px" align="center" justify="center" bg="rgba(0,168,142,0.10)" borderLeft={`1px solid ${LINE}`} borderBottom="2px solid rgba(22,35,31,0.55)" fontFamily={FONT_NUM} fontSize="12px" color="#3F4B47" whiteSpace="nowrap">
                            {label}
                          </Flex>
                        ))}
                        {['OD', 'OI'].map((eye, row) => (
                          <Box key={eye} display="contents">
                            <Flex direction="column" align="center" justify="center" borderTop={row ? `1px solid ${LINE}` : undefined}>
                              <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="24px" lineHeight="1" color={FOLDER_DEEP}>{eye}</Text>
                              <Text fontSize="10px" color="#5B6763">{eye === 'OD' ? 'derecho' : 'izquierdo'}</Text>
                            </Flex>
                            {measureFields.map(({ key }) => (
                              <Box key={key} borderLeft={`1px solid ${LINE}`} borderTop={row ? `1px solid ${LINE}` : undefined}>
                                {cellInput(`${key}_${side(eye)}`)}
                              </Box>
                            ))}
                          </Box>
                        ))}
                      </Box>
                    </Box>
                  </Box>

                  {/* Móvil / tablet: una tarjeta por ojo */}
                  <Stack display={{ base: 'flex', lg: 'none' }} spacing={4}>
                    {['OD', 'OI'].map((eye) => (
                      <Box key={eye} p={4} bg="#FFFFFF" borderRadius="10px" border="2px solid rgba(22,35,31,0.45)">
                        <Flex align="baseline" gap={2} mb={3}>
                          <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="28px" color={FOLDER_DEEP} lineHeight="1">{eye}</Text>
                          <Text fontSize="13px" color="#5B6763">{eye === 'OD' ? 'ojo derecho' : 'ojo izquierdo'}</Text>
                        </Flex>
                        <SimpleGrid columns={3} spacing={0} border={`1px solid ${LINE}`} borderRadius="6px" overflow="hidden">
                          {measureFields.map(({ label, key }, i) => (
                            <Box key={key} borderLeft={i % 3 ? `1px solid ${LINE}` : undefined} borderTop={i >= 3 ? `1px solid ${LINE}` : undefined}>
                              <Text fontFamily={FONT_NUM} fontSize="11px" textAlign="center" bg="rgba(0,168,142,0.10)" py="3px" color="#3F4B47">{label}</Text>
                              {cellInput(`${key}_${side(eye)}`, 'sm')}
                            </Box>
                          ))}
                        </SimpleGrid>
                      </Box>
                    ))}
                  </Stack>
                </Box>

                <Rule />

                {/* ---------- Diagnóstico ---------- */}
                <Flex direction="column" gridColumn={{ lg: 1 }} gridRow={{ lg: 3 }} minW={0} minH={0}>
                  <SectionHead
                    title="Diagnóstico"
                    hint="Escríbelo tú, o usa la sugerencia como punto de partida."
                    right={
                      <Button {...outlineBtn} h={{ base: '44px', lg: '36px' }} size={{ lg: 'sm' }} leftIcon={<Sparkles size={16} />} onClick={suggestDiagnosis}>
                        Sugerir diagnóstico
                      </Button>
                    }
                  />
                  <Textarea
                    aria-label="Diagnóstico" placeholder="Escriba el diagnóstico" rows={5} flex={{ lg: 1 }} minH={{ lg: '96px' }}
                    value={formData.diagnosis} onChange={(e) => setFormData(prev => ({ ...prev, diagnosis: e.target.value }))}
                    variant="unstyled" color={INK} fontSize={{ base: '18px', lg: '17px' }} px={3} resize="none" bg="#FFFFFF" borderRadius="4px"
                    border="1px solid rgba(22,35,31,0.12)" borderLeft="3px solid rgba(214,69,69,0.5)" sx={ruled}
                    _placeholder={{ color: 'rgba(22,35,31,0.3)' }} _focus={{ borderColor: ACCENT }}
                  />
                </Flex>

                <Rule />

                {/* ---------- Pruebas visuales ---------- */}
                <Flex direction="column" gap={{ base: 0, lg: 3 }} gridColumn={{ lg: 2 }} gridRow={{ lg: 3 }} minW={0}>
                  <Box display={{ base: 'block', lg: 'none' }}><SectionHead title="Capacidad visual" /></Box>

                  {/* Cercana: carta Jaeger */}
                  <Box mb={{ base: 8, lg: 0 }}>
                    <Flex justify="space-between" align="center" gap={3}>
                      <Text fontWeight={700} fontFamily={FONT_HEAD} fontSize={{ base: '19px', lg: '16px' }}>Visión cercana</Text>
                      <Box display={{ base: 'none', lg: 'block' }}>
                        <Checkbox isChecked={formData.needs_lenses_near} onChange={(e) => setFormData(prev => ({ ...prev, needs_lenses_near: e.target.checked }))} colorScheme="teal" sx={checkSx}>
                          <Text fontSize="14px">Precisa lentes</Text>
                        </Checkbox>
                      </Box>
                    </Flex>
                    <Text fontSize="14px" color="#5B6763" mb={3} display={{ base: 'block', lg: 'none' }}>Toca hasta qué línea de la carta Jaeger pudo leer.</Text>
                    <Flex wrap="wrap" gap={{ base: 2, lg: '6px' }} mb={{ base: 4, lg: 2 }} mt={{ lg: 1 }}>
                      {JAEGER_LINES.map((line, i) => {
                        const on = formData.near_vision_line === line;
                        return (
                          <Flex
                            key={line} as="button" type="button" aria-pressed={on} onClick={() => handleNearVisionLineChange(line)}
                            direction="column" align="center" justify="flex-end" w={{ base: '62px', lg: '38px' }} h={{ base: '76px', lg: '54px' }} pb="4px" borderRadius="8px" border="2px solid"
                            borderColor={on ? ACCENT : 'rgba(22,35,31,0.3)'} bg={on ? ACCENT : '#FFFFFF'} color={on ? 'white' : INK}
                            _hover={{ borderColor: ACCENT }}
                          >
                            <Text fontFamily="Georgia, 'Times New Roman', serif" lineHeight="1" fontSize={`${(compact ? 9 : 11) + i * (compact ? 2.3 : 3.4)}px`} mb="4px">Aa</Text>
                            <Text fontFamily={FONT_NUM} fontSize="9px" lineHeight="1">{line}</Text>
                          </Flex>
                        );
                      })}
                      <Flex
                        as="button" type="button" aria-pressed={formData.near_vision_line === "No lee"} onClick={() => handleNearVisionLineChange("No lee")}
                        align="center" justify="center" px={{ base: 4, lg: 3 }} h={{ base: '76px', lg: '54px' }} borderRadius="8px" border="2px solid" fontSize={{ base: '15px', lg: '14px' }} fontWeight={500}
                        borderColor={formData.near_vision_line === "No lee" ? RED : 'rgba(22,35,31,0.3)'}
                        bg={formData.near_vision_line === "No lee" ? RED : '#FFFFFF'} color={formData.near_vision_line === "No lee" ? 'white' : INK}
                      >
                        No lee
                      </Flex>
                    </Flex>
                    <Box display={{ base: 'block', lg: 'none' }}>
                      <Checkbox isChecked={formData.needs_lenses_near} onChange={(e) => setFormData(prev => ({ ...prev, needs_lenses_near: e.target.checked }))} colorScheme="teal" sx={checkSx}>
                        <Text fontSize="16px">Precisa lentes</Text>
                      </Checkbox>
                    </Box>
                  </Box>

                  {/* Lejana: Snellen */}
                  <Box mb={{ base: 8, lg: 0 }}>
                    <Flex justify="space-between" align="center" gap={3}>
                      <Text fontWeight={700} fontFamily={FONT_HEAD} fontSize={{ base: '19px', lg: '16px' }}>Visión lejana <Text as="span" fontWeight={400} fontSize="13px" color="#5B6763">· escala de Snellen</Text></Text>
                      <Box display={{ base: 'none', lg: 'block' }}>
                        <Checkbox isChecked={formData.needs_lenses_far} onChange={(e) => setFormData(prev => ({ ...prev, needs_lenses_far: e.target.checked }))} colorScheme="teal" sx={checkSx}>
                          <Text fontSize="14px">Precisa lentes</Text>
                        </Checkbox>
                      </Box>
                    </Flex>
                    <HStack spacing={3} mb={{ base: 4, lg: 2 }} mt={{ base: 3, lg: 1 }} wrap="wrap">
                      {[['20/20', '20/20 o superior', ACCENT], ['Menor a 20/20', 'Menor a 20/20', RED]].map(([val, text, col]) => {
                        const on = formData.far_vision === val;
                        return (
                          <Box
                            key={val} as="button" type="button" aria-pressed={on} onClick={() => setFormData(prev => ({ ...prev, far_vision: val }))}
                            px={5} h={{ base: '52px', lg: '38px' }} borderRadius="full" border="2px solid" fontSize={{ base: '16px', lg: '15px' }} fontWeight={500}
                            borderColor={on ? col : 'rgba(22,35,31,0.3)'} bg={on ? col : '#FFFFFF'} color={on ? 'white' : INK}
                          >
                            {text}
                          </Box>
                        );
                      })}
                    </HStack>
                    <Box display={{ base: 'block', lg: 'none' }}>
                      <Checkbox isChecked={formData.needs_lenses_far} onChange={(e) => setFormData(prev => ({ ...prev, needs_lenses_far: e.target.checked }))} colorScheme="teal" sx={checkSx}>
                        <Text fontSize="16px">Precisa lentes</Text>
                      </Checkbox>
                    </Box>
                  </Box>

                  {/* Colores */}
                  <Flex gap={4} align="flex-start">
                    <Box flexShrink={0} display={{ base: 'none', sm: 'block' }} aria-hidden="true">
                      <svg width={compact ? 54 : 72} height={compact ? 54 : 72} viewBox="0 0 64 64">
                        <circle cx="32" cy="32" r="31" fill="#F4EBD0" stroke="rgba(22,35,31,0.25)" />
                        {ISHIHARA.map((d, i) => (<circle key={i} cx={d.x} cy={d.y} r={d.s} fill={d.c} />))}
                      </svg>
                    </Box>
                    <Box flex="1">
                      <Text fontWeight={700} fontFamily={FONT_HEAD} fontSize={{ base: '19px', lg: '16px' }} mb={{ base: 2, lg: 1 }}>Percepción de colores</Text>
                      <RadioGroup
                        sx={radioSx}
                        value={formData.color_perception === null ? "" : formData.color_perception ? "good" : "bad"}
                        onChange={(val) => setFormData(prev => ({ ...prev, color_perception: val === "good" }))}
                      >
                        <Stack spacing={{ base: 3, lg: 1 }}>
                          <Radio value="good" colorScheme="teal" alignItems="flex-start">
                            <Text fontSize={{ base: '16px', lg: '14px' }}>Distingue y diferencia los colores.</Text>
                          </Radio>
                          <Box>
                            <Radio value="bad" colorScheme="red" alignItems="flex-start">
                              <Text fontSize={{ base: '16px', lg: '14px' }}>Dificultad para distinguir estos colores:</Text>
                            </Radio>
                            {formData.color_perception === false && (
                              <Input
                                placeholder="Ej. rojo, verde..." value={formData.color_issues}
                                onChange={(e) => setFormData(prev => ({ ...prev, color_issues: e.target.value }))}
                                mt={1} ml={7} w="calc(100% - 28px)" variant="unstyled" h="36px" fontSize="16px" color={INK} borderRadius={0}
                                borderBottom="2px dotted" borderColor="rgba(22,35,31,0.35)" _focus={{ borderColor: ACCENT, borderBottomStyle: 'solid' }}
                              />
                            )}
                          </Box>
                        </Stack>
                      </RadioGroup>
                    </Box>
                  </Flex>
                </Flex>

                <Rule />

                {/* ---------- Consentimiento ---------- */}
                <Flex direction="column" display={{ base: 'flex', lg: 'none' }} minW={0}>
                  <Box display={{ base: 'block', lg: 'none' }}>
                    <SectionHead title="Consentimiento informado" hint="El paciente debe leer, aceptar y firmar antes de guardar el examen." />
                  </Box>

                  <Box border="2px dashed" borderColor="rgba(22,35,31,0.3)" borderRadius="10px" p={{ base: 4, md: 6, lg: 2.5 }} mb={{ base: 5, lg: 0 }}>
                    <Box mb={{ base: 3, lg: 0 }} display={{ base: 'block', lg: 'none' }}>
                      <Button size="sm" variant="link" color="#00806B" type="button" onClick={() => setShowConsentText((v) => !v)}>
                        {showConsentText ? 'Ocultar detalle' : 'Leer el consentimiento completo'}
                      </Button>
                    </Box>
                    <Collapse in={showConsentText} animateOpacity>
                      <Box fontSize="14px" color="#3F4B47" bg="#FFFFFF" border="1px solid rgba(22,35,31,0.15)" borderRadius="6px" p={4} mb={4} maxH="150px" overflowY="auto">
                        Declaro que he sido informado(a) de manera clara sobre el procedimiento de
                        evaluación optométrica que se me va a realizar (refracción, pruebas de agudeza
                        visual y percepción de colores), sus objetivos y alcances. Entiendo que los
                        resultados obtenidos servirán como base para una recomendación óptica y/o
                        referencia médica si fuera necesario. He tenido la oportunidad de resolver mis
                        dudas y otorgo mi consentimiento voluntario para la realización de este examen.
                      </Box>
                    </Collapse>
                    <Checkbox
                      isChecked={formData.informed_consent} onChange={(e) => setFormData(prev => ({ ...prev, informed_consent: e.target.checked }))}
                      colorScheme="teal" alignItems="flex-start" sx={checkSx}
                    >
                      <Text fontSize={{ base: '16px', lg: '15px' }}>He leído y acepto el consentimiento informado para este examen. *</Text>
                    </Checkbox>
                    <Box display={{ base: 'none', lg: 'block' }} ml="28px" mt="2px">
                      <Button size="xs" variant="link" color="#00806B" type="button" onClick={() => setShowConsentText((v) => !v)}>
                        {showConsentText ? 'Ocultar detalle' : 'Leer el consentimiento completo'}
                      </Button>
                    </Box>
                  </Box>

                  <Box border="2px dashed" borderColor="rgba(22,35,31,0.3)" borderRadius="10px" p={{ base: 4, md: 5, lg: 2.5 }} mb={{ base: 6, lg: 0 }}>
                    <Checkbox
                      isChecked={formData.clinical_history_consent} onChange={(e) => setFormData(prev => ({ ...prev, clinical_history_consent: e.target.checked }))}
                      colorScheme="teal" alignItems="flex-start" sx={checkSx}
                    >
                      <Text fontSize={{ base: '16px', lg: '14px' }}>Autorizo que mis medidas y resultados se registren en un historial clínico para futuras consultas. <Text as="span" color="#5B6763">(opcional)</Text></Text>
                    </Checkbox>
                    <Text fontSize="13px" color="#5B6763" mt={1} ml="28px" display={{ base: 'block', lg: 'none' }}>
                      Es independiente del consentimiento del examen: es opcional, pero recomendada para dar mejor seguimiento a su salud visual.
                    </Text>
                  </Box>
                </Flex>

                <Box gridColumn={{ lg: 3 }} gridRow={{ lg: 3 }} minW={0} alignSelf={{ lg: 'center' }}>
                  <SignatureSlip
                    key={sigKey}
                    compact={compact}
                    name={patientName}
                    idNumber={selectedPatient?.pt_ci}
                    value={formData.informed_consent_signature}
                    onSave={(signatureDataUrl) => setFormData(prev => ({ ...prev, informed_consent_signature: signatureDataUrl }))}
                  />
                </Box>

                {/* ---------- Pie ---------- */}
                <Flex gridColumn={{ lg: '1 / -1' }} gridRow={{ lg: 4 }} justify="space-between" align="center" wrap="wrap" gap={4} pt={{ base: 6, lg: 2 }} mt={{ base: 9, lg: 0 }} borderTop="1px dashed" borderColor="rgba(22,35,31,0.25)">
                  <Box display={{ base: 'none', lg: 'block' }} flex="1" minW={0}>
                    <Collapse in={showConsentText} animateOpacity>
                      <Box fontSize="13px" color="#3F4B47" bg="#FFFFFF" border="1px solid rgba(22,35,31,0.15)" borderRadius="6px" p={3} mb={2} maxH="110px" overflowY="auto">
                        Declaro que he sido informado(a) de manera clara sobre el procedimiento de evaluación optométrica que se me va a realizar (refracción, pruebas de agudeza visual y percepción de colores), sus objetivos y alcances. Entiendo que los resultados obtenidos servirán como base para una recomendación óptica y/o referencia médica si fuera necesario. He tenido la oportunidad de resolver mis dudas y otorgo mi consentimiento voluntario para la realización de este examen.
                      </Box>
                    </Collapse>
                    <Flex align="center" gap={3} wrap="wrap">
                      <Checkbox
                        isChecked={formData.informed_consent} onChange={(e) => setFormData(prev => ({ ...prev, informed_consent: e.target.checked }))}
                        colorScheme="teal" sx={checkSx}
                      >
                        <Text fontSize="14px">He leído y acepto el consentimiento informado de este examen. *</Text>
                      </Checkbox>
                      <Button size="xs" variant="link" color="#00806B" type="button" onClick={() => setShowConsentText((v) => !v)}>
                        {showConsentText ? 'Ocultar' : 'Leer completo'}
                      </Button>
                    </Flex>
                    <Checkbox
                      mt={1} isChecked={formData.clinical_history_consent} onChange={(e) => setFormData(prev => ({ ...prev, clinical_history_consent: e.target.checked }))}
                      colorScheme="teal" sx={checkSx}
                    >
                      <Text fontSize="14px">Autorizo guardar mis medidas en mi historial clínico <Text as="span" color="#5B6763">(opcional)</Text></Text>
                    </Checkbox>
                  </Box>
                  <Text fontSize="13px" color="#5B6763" maxW="420px">
                    {!formData.patient_id && lastSavedPatientId ? (() => {
                      const p = patients.find((pt) => String(pt.id) === String(lastSavedPatientId));
                      return <>Continuar venta de: <b>{p ? `${p.pt_firstname} ${p.pt_lastname}` : 'paciente recién atendido'}</b></>;
                    })() : ''}
                  </Text>
                  <HStack spacing={4} wrap="wrap" justify="flex-end">
                    <Button
                      type="button" {...outlineBtn} h={{ base: '56px', lg: '46px' }} px={7}
                      onClick={() => handleNavigate(`/sales/${formData.patient_id || lastSavedPatientId}`)}
                      isDisabled={!formData.patient_id && !lastSavedPatientId}
                    >
                      Realizar venta
                    </Button>
                    <Button type="submit" {...stampKey} leftIcon={<Stamp size={20} />} isLoading={isSaving} loadingText="Guardando..." isDisabled={isSaving || stamped}>
                      Guardar medidas
                    </Button>
                  </HStack>
                </Flex>

                {/* Sello */}
                {stamped && (
                  <Flex position="absolute" inset={0} align="center" justify="center" pointerEvents="none" bg="rgba(241,239,230,0.6)" borderRadius="10px">
                    <Box
                      className="stamp-anim" animation="stampIn .45s cubic-bezier(.3,1.4,.5,1) both" border="6px solid" borderColor={ACCENT} color={ACCENT} borderRadius="12px" px={8} py={3}
                      fontFamily={FONT_HEAD} fontWeight={800} fontSize={{ base: '30px', md: '52px' }} letterSpacing="0.04em" transform="rotate(-12deg)" textAlign="center"
                    >
                      MEDIDAS GUARDADAS
                    </Box>
                  </Flex>
                )}
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>

      <ScanRxModal
        isOpen={isScanOpen}
        onClose={() => setIsScanOpen(false)}
        onApply={handleApplyScan}
      />
    </Box>
  );
};

export default MeasuresFinal;
