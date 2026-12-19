import { useState, useEffect } from 'react';
import { supabase } from '../../api/supabase';
import {
  Box,
  Button,
  Input,
  Select,
  Textarea,
  SimpleGrid,
  useColorModeValue,
  useToast,
  HStack,
  Stack,
  Text,
  Flex,
  Switch,
  Checkbox,
  Collapse,
} from '@chakra-ui/react';
import { useNavigate } from 'react-router-dom';
import PhoneInput from 'react-phone-input-2';
import 'react-phone-input-2/lib/style.css';
import { Users, CircleCheck, Stamp } from 'lucide-react';
import { useAuth } from '../AuthContext';

const ACCENT = '#00A88E';

const INK = '#16231F';
const AMBER = '#F2C94C';
const RED = '#D64545';
const FONT_HEAD = "'Bricolage Grotesque', 'Segoe UI', system-ui, sans-serif";
const FONT_NUM = "'DM Mono', ui-monospace, Menlo, monospace";

// Cédula ecuatoriana: verificación suave (solo informa, nunca bloquea el guardado,
// porque también se registran pacientes con pasaporte u otro documento).
const cedulaOk = (c) => {
  if (!/^\d{10}$/.test(c)) return false;
  const prov = Number(c.slice(0, 2));
  if (prov < 1 || prov > 24 || Number(c[2]) > 5) return false;
  let s = 0;
  for (let i = 0; i < 9; i++) {
    let v = Number(c[i]) * (i % 2 === 0 ? 2 : 1);
    if (v > 9) v -= 9;
    s += v;
  }
  return (10 - (s % 10)) % 10 === Number(c[9]);
};

const getTodayDate = () => new Date().toISOString().split('T')[0];

// Calcula la edad exacta a partir de la fecha de nacimiento (nunca se
// vuelve a escribir a mano, así que nunca queda desactualizada o mal).
const calculateAge = (birthdate) => {
  if (!birthdate) return '';
  const today = new Date();
  const birth = new Date(`${birthdate}T00:00:00`);
  if (isNaN(birth.getTime())) return '';
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 0 ? age : '';
};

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

// Campo escrito directamente sobre la ficha: sin caja, solo una línea punteada.
const Field = ({ label, name, type = 'text', value, onChange, onBlur, error, required, big, mono, max, placeholder, hint }) => (
  <Box>
    <Text fontSize="13px" color="#5B6763" mb="2px">{label}{required ? ' *' : ''}</Text>
    <Input
      name={name} type={type} value={value} onChange={onChange} onBlur={onBlur} max={max} placeholder={placeholder}
      variant="unstyled" color={INK} h={big ? { base: '60px', lg: '52px' } : { base: '46px', lg: '42px' }} px={0} borderRadius={0}
      fontFamily={big ? FONT_HEAD : mono ? FONT_NUM : undefined}
      fontWeight={big ? 800 : 400} letterSpacing={big ? '-0.03em' : undefined}
      fontSize={big ? { base: '30px', md: '46px', lg: '34px' } : '19px'}
      borderBottom="2px dotted" borderColor={error ? RED : 'rgba(22,35,31,0.35)'}
      _focus={{ borderColor: ACCENT, borderBottomStyle: 'solid' }}
      _placeholder={{ color: 'rgba(22,35,31,0.28)' }}
      style={{ colorScheme: 'light' }}
    />
    {error ? <Text fontSize="12px" color={RED} mt={1}>{error}</Text> : hint ? <Text fontSize="12px" mt={1}>{hint}</Text> : null}
  </Box>
);

const RegisterPatientForm = () => {
  useFonts();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();

  const [formData, setFormData] = useState({
    user_id: '',
    pt_firstname: '',
    pt_lastname: '',
    pt_occupation: '',
    pt_address: '',
    pt_phone: '',
    pt_birthdate: '',
    pt_birthdate_approx: false,
    pt_data_consent: false,
    pt_age: '',
    pt_ci: '',
    pt_city: '',
    pt_email: '',
    pt_consultation_reason: '',
    pt_recommendations: '',
    sexo: '',
    date: getTodayDate(),
    branch_id: '',
  });

  const [branches, setBranches] = useState([]);
  const [errors, setErrors] = useState({});
  const [showDataPolicyText, setShowDataPolicyText] = useState(false);
  const [existingPatientId, setExistingPatientId] = useState(null);
  const [checkingCi, setCheckingCi] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [stamped, setStamped] = useState(false);
  const [showNote, setShowNote] = useState(true);

  useEffect(() => {
    fetchBranches();
  }, []);

  // El "responsable" ya no se elige a mano de una lista larga (eso permitía
  // registrar a nombre de cualquier otro usuario). Se toma directo de la
  // sesión activa, así siempre queda el registro correcto de quién lo hizo.
  useEffect(() => {
    if (user?.id) {
      setFormData((prev) => ({ ...prev, user_id: user.id }));
    }
  }, [user]);

  // La sucursal tampoco se pregunta a mano — se detecta sola desde la
  // sesión (igual que en Ventas y Egresos). Antes era obligatorio
  // elegirla manualmente y, en el celular con el formulario tan largo,
  // era fácil no verla y quedar bloqueado sin poder guardar.
  useEffect(() => {
    if (user?.branch_id) {
      setFormData((prev) => ({ ...prev, branch_id: prev.branch_id || String(user.branch_id) }));
    }
  }, [user]);

  const fetchBranches = async () => {
    try {
      const { data, error } = await supabase.from('branchs').select('id, name');
      if (error) throw error;
      setBranches(data);
    } catch (error) {
      console.error('Error fetching branches:', error);
    }
  };

  // Al salir del campo C.I., revisa si ya existe un paciente registrado con
  // esa cédula. Si existe, carga todos sus datos (no solo el nombre) y deja
  // claro que se va a ACTUALIZAR a esa persona en vez de crear un duplicado.
  const checkExistingPatient = async () => {
    const ci = formData.pt_ci.trim();
    if (!ci) {
      setExistingPatientId(null);
      return;
    }
    setCheckingCi(true);
    try {
      const { data, error } = await supabase
        .from('patients')
        .select('*')
        .eq('pt_ci', ci)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setExistingPatientId(data.id);
        setFormData((prev) => ({
          ...prev,
          ...data,
          date: getTodayDate(), // la fecha de esta visita sigue siendo hoy
          user_id: user?.id || data.user_id, // quien atiende hoy, no el de la vez pasada
          branch_id: user?.branch_id ? String(user.branch_id) : data.branch_id, // la sucursal de hoy, no la de la vez pasada
        }));
        toast({
          title: "Paciente ya registrado",
          description: `Se cargaron los datos de ${data.pt_firstname} ${data.pt_lastname}. Puedes actualizarlos o guardarlos tal cual.`,
          status: "info",
          variant: "left-accent",
          duration: 5000,
          isClosable: true,
          containerStyle: { borderRadius: "14px", overflow: "hidden" },
        });
      } else {
        setExistingPatientId(null);
      }
    } catch (err) {
      console.error('Error buscando cédula:', err);
    } finally {
      setCheckingCi(false);
    }
  };

  const handleRegisterAsNew = () => {
    setExistingPatientId(null);
    handleReset();
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.pt_firstname.trim()) newErrors.pt_firstname = 'El nombre es obligatorio.';
    if (!formData.pt_lastname.trim()) newErrors.pt_lastname = 'El apellido es obligatorio.';
    if (!formData.pt_phone.trim()) newErrors.pt_phone = 'El teléfono es obligatorio.';
    if (!formData.pt_birthdate) newErrors.pt_birthdate = 'La fecha de nacimiento es obligatoria.';
    if (!formData.date) newErrors.date = 'La fecha es obligatoria.';
    if (!formData.branch_id) newErrors.branch_id = 'Tu usuario no tiene una sucursal asignada — pídele al admin que te la asigne en Configuración de Usuarios.';

    if (formData.pt_email && !/\S+@\S+\.\S+/.test(formData.pt_email)) {
      newErrors.pt_email = 'El formato del correo no es válido.';
    }

    if (!formData.pt_data_consent) {
      newErrors.pt_data_consent = 'Debe aceptar el tratamiento de datos personales para continuar.';
    }

    return newErrors;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const handleBirthdateChange = (e) => {
    const birthdate = e.target.value;
    setFormData((prev) => ({
      ...prev,
      pt_birthdate: birthdate,
      pt_age: calculateAge(birthdate),
    }));
    if (errors.pt_birthdate) {
      setErrors((prev) => ({ ...prev, pt_birthdate: null }));
    }
  };

  // Modo aproximado: si no recuerda el día/mes exacto, solo pide el año
  // (y opcionalmente el mes). Igual se guarda como fecha real en la BD
  // (día 1 por defecto), así la edad se sigue calculando sola con el tiempo
  // y más adelante sirve para una función de mensajes de cumpleaños.
  const currentYear = new Date().getFullYear();
  const [approxYear, setApproxYear] = useState('');
  const [approxMonth, setApproxMonth] = useState('');

  const applyApproxDate = (year, month) => {
    if (!year) {
      setFormData((prev) => ({ ...prev, pt_birthdate: '', pt_age: '' }));
      return;
    }
    const mm = month ? String(month).padStart(2, '0') : '01';
    const birthdate = `${year}-${mm}-01`;
    setFormData((prev) => ({
      ...prev,
      pt_birthdate: birthdate,
      pt_age: calculateAge(birthdate),
    }));
    if (errors.pt_birthdate) {
      setErrors((prev) => ({ ...prev, pt_birthdate: null }));
    }
  };

  const toggleApproxMode = () => {
    const turningOn = !formData.pt_birthdate_approx;
    setFormData((prev) => ({
      ...prev,
      pt_birthdate_approx: turningOn,
      pt_birthdate: '',
      pt_age: '',
    }));
    setApproxYear('');
    setApproxMonth('');
  };

  // Guarda (crea o actualiza) al paciente y devuelve su id real ya
  // confirmado en la base de datos, o null si falló. La usan tanto
  // "Guardar" como "Guardar y Continuar a Medidas", así nunca se puede
  // llegar a Medidas con un paciente que en realidad no se guardó.
  const savePatient = async () => {
    // Bloqueo real: si ya hay un guardado en curso (ej. por internet lento),
    // un segundo clic no dispara una segunda petición. No es solo deshabilitar
    // el botón visualmente — se corta aquí mismo, de forma síncrona.
    if (isSaving) return null;
    setIsSaving(true);

    try {
      const newErrors = validateForm();
      setErrors(newErrors);

      if (Object.keys(newErrors).length > 0) {
        toast({
          title: "Campos incompletos o inválidos",
          description: "Por favor, revisa los campos marcados en rojo.",
          status: "warning",
          variant: "left-accent",
          duration: 3000,
          isClosable: true,
          containerStyle: { borderRadius: "14px", overflow: "hidden" },
        });
        return null;
      }

      const { id, ...rest } = formData; // nunca reenviar un "id" viejo en un insert
      const dataToSave = {
        ...rest,
        pt_data_consent_at: formData.pt_data_consent ? new Date().toISOString() : null,
        last_visit_at: new Date().toISOString(),
      };

      const { data, error } = existingPatientId
        ? await supabase.from('patients').update(dataToSave).eq('id', existingPatientId).select()
        : await supabase.from('patients').insert([dataToSave]).select();

      if (error) {
        if (error.message && error.message.toLowerCase().includes('duplicate') && error.message.toLowerCase().includes('patients_unique_ci_per_tenant')) {
          toast({
            title: "Cédula repetida",
            description: "Ya existe un paciente registrado con esta cédula.",
            status: "warning",
            variant: "left-accent",
            duration: 4000,
            isClosable: true,
            containerStyle: { borderRadius: "14px", overflow: "hidden" },
          });
        } else {
          toast({
            title: "Error",
            description: "No se pudo guardar el paciente.",
            status: "error",
            variant: "left-accent",
            duration: 3000,
            isClosable: true,
            containerStyle: { borderRadius: "14px", overflow: "hidden" },
          });
        }
        console.error("Error:", error);
        return null;
      }

      const savedId = existingPatientId || data?.[0]?.id || null;

      toast({
        title: existingPatientId ? "¡Actualizado!" : "¡Registrado!",
        description: existingPatientId
          ? "Los datos del paciente se actualizaron correctamente."
          : "El paciente se guardó correctamente.",
        status: "success",
        variant: "left-accent",
        duration: 3000,
        isClosable: true,
        containerStyle: { borderRadius: "14px", overflow: "hidden" },
      });

      return savedId;
    } catch (err) {
      console.error('Error desconocido:', err);
      toast({
        title: "Error inesperado",
        description: "Intenta nuevamente.",
        status: "error",
        variant: "left-accent",
        duration: 4000,
        containerStyle: { borderRadius: "14px", overflow: "hidden" },
      });
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  // Guarda y, si salió bien, navega directo a Medidas con el paciente real
  // ya vinculado (sin depender de localStorage ni de que coincida por nombre).
  const handleSaveAndGoToMeasures = async () => {
    const savedId = await savePatient();
    if (savedId) {
      // El sello cae sobre la ficha y recién después se pasa a Medidas.
      setStamped(true);
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(() => navigate(`/measures-final/${savedId}`), reduce ? 300 : 1100);
    }
  };

  const handleReset = () => {
    setFormData({
      user_id: user?.id || '',
      pt_firstname: '',
      pt_lastname: '',
      pt_occupation: '',
      pt_address: '',
      pt_phone: '',
      pt_birthdate: '',
      pt_birthdate_approx: false,
      pt_data_consent: false,
      pt_age: '',
      pt_ci: '',
      pt_city: '',
      pt_email: '',
      pt_consultation_reason: '',
      pt_recommendations: '',
      sexo: '',
      date: getTodayDate(),
      branch_id: '',
    });
    setErrors({});
    setApproxYear('');
    setApproxMonth('');
  };

  const handleNavigate = (route = null) => {
    if (route) {
      navigate(route);
      return;
    }
    if (!user || !user.role_id) {
      navigate('/login-form');
      return;
    }
    switch (user.role_id) {
      case 1:
      case 4:
        navigate('/admin');
        break;
      case 2:
        navigate('/optometra');
        break;
      case 3:
        navigate('/vendedor');
        break;
      default:
        navigate('/');
    }
  };

  // El escritorio es el fondo propio de la app (no se pinta otro color encima);
  // carpeta y papel se adaptan al modo para convivir con el menú y el encabezado.
  const FOLDER = useColorModeValue('#00A88E', '#0B8573');
  const FOLDER_DEEP = useColorModeValue('#007F6B', '#06564A');
  const PAPER = useColorModeValue('#FBFBF7', '#F1EFE6');
  // Anillos de enfoque (como los de un lente) que nacen de la esquina superior derecha
  const rings = useColorModeValue('rgba(0,168,142,0.11)', 'rgba(0,168,142,0.10)');
  const glow = useColorModeValue('rgba(0,168,142,0.10)', 'rgba(0,168,142,0.12)');
  const muted = useColorModeValue('gray.600', 'gray.400');
  const branchName = branches.find((b) => String(b.id) === String(formData.branch_id))?.name;
  const fullName = `${formData.pt_firstname} ${formData.pt_lastname}`.trim();
  const initials = `${formData.pt_firstname.trim()[0] || ''}${formData.pt_lastname.trim()[0] || ''}`.toUpperCase();
  const ci = formData.pt_ci.trim();
  const folderNo = existingPatientId ? `N.º ${String(existingPatientId).padStart(6, '0')}` : 'Paciente nuevo';
  const ruled = {
    backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 31px, rgba(96,140,190,0.35) 31px 32px)',
    lineHeight: '32px',
  };


  const renderSexo = (vertical) => (
                <Box>
                  <Text fontSize="13px" color="#5B6763" mb="6px">Sexo</Text>
                  <Stack direction={vertical ? 'column' : 'row'} align="flex-start" spacing={2} role="group" aria-label="Sexo">
                    {['Femenino', 'Masculino'].map((s) => {
                      const on = formData.sexo === s;
                      return (
                        <Box as="button" key={s} type="button" aria-pressed={on} onClick={() => handleChange({ target: { name: 'sexo', value: on ? '' : s } })}
                          px={5} h="34px" borderRadius="full" border="2px solid" fontSize="14px" fontWeight={500}
                          borderColor={on ? ACCENT : 'rgba(22,35,31,0.25)'} bg={on ? ACCENT : 'transparent'} color={on ? '#fff' : INK}
                          _hover={{ bg: on ? '#00967f' : 'rgba(0,168,142,0.12)' }} _focusVisible={{ outline: `3px solid ${ACCENT}`, outlineOffset: '2px' }}>
                          {s}
                        </Box>
                      );
                    })}
                  </Stack>
                  {errors.sexo && <Text fontSize="12px" color={RED} mt={1}>{errors.sexo}</Text>}
                </Box>
  );
  const SEXO_BASE = renderSexo(false);
  const BIRTH = (
                <Box>
                  <Text fontSize="13px" color="#5B6763" mb="2px">Fecha de nacimiento *</Text>
                  {!formData.pt_birthdate_approx ? (
                    <Input type="date" name="pt_birthdate" value={formData.pt_birthdate} onChange={handleBirthdateChange} max={getTodayDate()}
                      variant="unstyled" h="36px" px={0} color={INK} fontFamily={FONT_NUM} borderRadius={0} borderBottom="2px dotted" borderColor={errors.pt_birthdate ? RED : 'rgba(22,35,31,0.35)'} _focus={{ borderColor: ACCENT, borderBottomStyle: 'solid' }} style={{ colorScheme: 'light' }} />
                  ) : (
                    <SimpleGrid columns={2} spacing={3}>
                      <Select variant="flushed" color={INK} borderColor="rgba(22,35,31,0.35)" placeholder="Año (obligatorio)" value={approxYear}
                        onChange={(e) => { setApproxYear(e.target.value); applyApproxDate(e.target.value, approxMonth); }}>
                        {Array.from({ length: 100 }, (_, i) => currentYear - i).map((y) => <option key={y} value={y}>{y}</option>)}
                      </Select>
                      <Select variant="flushed" color={INK} borderColor="rgba(22,35,31,0.35)" placeholder="Mes (opcional)" value={approxMonth}
                        onChange={(e) => { setApproxMonth(e.target.value); applyApproxDate(approxYear, e.target.value); }}>
                        {['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'].map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                      </Select>
                    </SimpleGrid>
                  )}
                  {errors.pt_birthdate && <Text fontSize="12px" color={RED} mt={1}>{errors.pt_birthdate}</Text>}
                  <HStack spacing={2} mt={2}>
                    <Switch size="sm" colorScheme="teal" isChecked={formData.pt_birthdate_approx} onChange={toggleApproxMode} sx={{ "span.chakra-switch__track": { bg: "rgba(22,35,31,0.28)" }, "span.chakra-switch__track[data-checked]": { bg: ACCENT } }} />
                    <Text fontSize="12px" color="#6B7773">Fecha aproximada{formData.pt_birthdate_approx ? ' · la edad se sigue actualizando sola' : ''}</Text>
                  </HStack>
                </Box>
  );
  const PHONE = (
                <Box>
                  <Text fontSize="13px" color="#5B6763" mb="4px">Teléfono *</Text>
                  <PhoneInput
                    country={'ec'}
                    value={formData.pt_phone}
                    onChange={(value) => {
                      setFormData((prev) => ({ ...prev, pt_phone: value }));
                      if (errors.pt_phone) setErrors((prev) => ({ ...prev, pt_phone: null }));
                    }}
                    containerStyle={{ width: '100%' }}
                    inputProps={{ name: 'phone' }}
                    inputStyle={{ width: '100%', height: '40px', border: 'none', borderBottom: `2px dotted ${errors.pt_phone ? RED : 'rgba(22,35,31,0.35)'}`, borderRadius: 0, background: 'transparent', color: INK, fontSize: '16px', fontFamily: FONT_NUM, paddingLeft: '52px', boxShadow: 'none' }}
                    buttonStyle={{ background: 'transparent', border: 'none', borderBottom: `2px dotted ${errors.pt_phone ? RED : 'rgba(22,35,31,0.35)'}`, borderRadius: 0 }}
                    dropdownStyle={{ zIndex: 9999, color: INK }}
                  />
                  {errors.pt_phone && <Text fontSize="12px" color={RED} mt={1}>{errors.pt_phone}</Text>}
                </Box>
  );
  const SUBMIT = (
                <Button type="submit" size="lg" h="56px" px={7} bg={FOLDER} color="white" borderRadius="10px"
                  border="2px solid" borderColor={FOLDER_DEEP} boxShadow={`0 5px 0 ${FOLDER_DEEP}`}
                  fontFamily={FONT_HEAD} fontWeight={800} letterSpacing="-0.01em" leftIcon={<Stamp size={20} />}
                  transform="rotate(-1deg)" transition="transform .08s, box-shadow .08s"
                  _hover={{ bg: FOLDER, filter: 'brightness(1.07)' }}
                  _active={{ transform: 'translateY(4px) rotate(-1deg)', boxShadow: `0 1px 0 ${FOLDER_DEEP}` }}
                  _focusVisible={{ boxShadow: `0 5px 0 ${FOLDER_DEEP}, 0 0 0 3px ${AMBER}` }}
                  isLoading={isSaving} loadingText="Guardando..." isDisabled={isSaving || stamped}>
                  {existingPatientId ? 'Actualizar y continuar a Medidas' : 'Guardar y continuar a Medidas'}
                </Button>
  );

  return (
    <Box minH={{ base: "100vh", lg: "calc(100vh - 64px)" }} display="flex" flexDirection="column" py={{ base: 4, md: 6, lg: 2 }} px={{ base: 2, md: 4 }}
      backgroundImage={`radial-gradient(ellipse 60% 50% at 88% 0%, ${glow}, transparent 70%), repeating-radial-gradient(circle at 88% -6%, transparent 0 62px, ${rings} 62px 63px)`}
      backgroundAttachment="fixed">
      <style>{`
        @keyframes stampIn { 0% { transform: scale(2.4) rotate(-22deg); opacity: 0; } 60% { transform: scale(0.94) rotate(-12deg); opacity: 1; } 100% { transform: scale(1) rotate(-12deg); opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .stamp-anim { animation: none !important; } }
        .react-tel-input .form-control:focus { box-shadow: none !important; border-color: ${ACCENT} !important; }
      `}</style>

      <Box maxW="1360px" w="100%" mx="auto" flex="1" display="flex" flexDirection="column">
        <Flex justify="space-between" align="center" mb={4} wrap="wrap" gap={2} display={{ base: 'flex', lg: 'none' }}>
          <Button size="sm" variant="ghost" leftIcon={<Users size={16} />} onClick={() => handleNavigate('/list-patients')}>
            Ver pacientes
          </Button>
          {user && <Text fontSize="xs" color={muted}>Registrado por {user.firstname} {user.lastname}</Text>}
        </Flex>

        {/* Carpeta */}
        <Box position="relative" pt="38px" flex="1" display="flex" flexDirection="column">
          {/* Escritorio: acciones sobre la mesa, a la altura de la pestaña */}
          <Flex position="absolute" top={0} right={0} h="40px" align="center" gap={4} display={{ base: 'none', lg: 'flex' }}>
            {user && <Text fontSize="xs" color={muted}>Registrado por {user.firstname} {user.lastname}</Text>}
            <Button size="sm" variant="ghost" leftIcon={<Users size={16} />} onClick={() => handleNavigate('/list-patients')}>Ver pacientes</Button>
          </Flex>
          <Flex position="absolute" top={0} left="26px" h="40px" px={5} align="center" bg={FOLDER} color="white" borderTopRadius="14px" fontFamily={FONT_HEAD} fontWeight={800} letterSpacing="-0.01em" fontSize="15px">
            {folderNo}
          </Flex>

          {/* Nota adhesiva: paciente que ya existe */}
          {existingPatientId && showNote && (
            <Box position="absolute" top={{ base: '-6px', lg: '-2px' }} right={{ base: '8px', md: '28px', lg: 'auto' }} left={{ lg: '290px' }} zIndex={3} bg={AMBER} color={INK} w={{ base: '220px', md: '270px', lg: '660px' }} p={{ base: 3, lg: 2 }} px={{ lg: 4 }} fontSize="13px" lineHeight="1.35"
              display={{ lg: 'flex' }} alignItems={{ lg: 'center' }} gap={{ lg: 4 }}
              transform={{ base: 'rotate(2deg)', lg: 'rotate(-0.6deg)' }} boxShadow="0 10px 18px -8px rgba(0,0,0,0.45)">
              <Text as="span" flex="1">Esta cédula ya está registrada. Se cargaron sus datos y al guardar se <b>actualizan</b>, no se crea un paciente nuevo.</Text>
              <Button mt={{ base: 2, lg: 0 }} flexShrink={0} size="xs" variant="outline" borderColor={INK} color={INK} _hover={{ bg: 'rgba(0,0,0,0.08)' }} onClick={() => { handleRegisterAsNew(); setShowNote(true); }}>
                No es la misma persona
              </Button>
            </Box>
          )}

          <Box flex="1" display="flex" bg={FOLDER} borderRadius="4px 20px 20px 20px" p={{ base: 2, md: 3 }} boxShadow="0 30px 60px -28px rgba(0,0,0,0.6)">
            <Box as="form" position="relative" bg={PAPER} color={INK} borderRadius="10px" flex="1" minW={0} display="flex" flexDirection="column" px={{ base: 5, md: 14, lg: 8 }} pt={{ base: 8, md: 12, lg: 6 }} pb={{ base: 6, md: 10, lg: 4 }}
              onSubmit={(e) => { e.preventDefault(); handleSaveAndGoToMeasures(); }}>

              {/* Clip */}
              <Box position="absolute" top="-16px" left={{ base: "auto", md: "44%" }} right={{ base: "40px", md: "auto" }} aria-hidden="true">
                <svg width="30" height="74" viewBox="0 0 30 74" fill="none" stroke="#8D9692" strokeWidth="3" strokeLinecap="round"><path d="M9 20V56a6 6 0 0012 0V12a9 9 0 00-18 0v46a14 14 0 0028 0V24" /></svg>
              </Box>

              {/* ===== MÓVIL / TABLET ===== */}
              <Box display={{ base: 'block', lg: 'none' }}>
              {/* Encabezado: foto + nombre */}
              <Flex gap={{ base: 4, md: 8 }} align="center" direction={{ base: 'column', sm: 'row' }} mb={10} mt={2}>
                <Box position="relative" flexShrink={0}>
                  <Flex boxSize={{ base: '112px', md: '150px' }} align="center" justify="center" borderRadius="12px" bg="#EEF1EE" fontFamily={FONT_HEAD} fontWeight={800} fontSize={{ base: "38px", md: "52px" }} color={initials ? INK : 'rgba(22,35,31,0.3)'}
                    sx={{ backgroundImage: `linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK})`,
                      backgroundSize: '14px 2px, 2px 14px, 14px 2px, 2px 14px, 14px 2px, 2px 14px, 14px 2px, 2px 14px',
                      backgroundPosition: 'left top, left top, right top, right top, left bottom, left bottom, right bottom, right bottom', backgroundRepeat: 'no-repeat' }}>
                    {initials || '--'}
                  </Flex>
                  <Flex position="absolute" right="-14px" bottom="-14px" boxSize="58px" borderRadius="full" bg={ACCENT} color="white" direction="column" align="center" justify="center" lineHeight="1" border="3px solid" borderColor={PAPER}>
                    <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="22px">{formData.pt_age !== '' ? formData.pt_age : '--'}</Text>
                    <Text fontSize="10px">{formData.pt_birthdate_approx && formData.pt_age !== '' ? 'aprox.' : 'años'}</Text>
                  </Flex>
                </Box>
                <SimpleGrid columns={{ base: 1, md: 2 }} spacing={{ base: 4, md: 6 }} flex="1" w="full">
                  <Field big required label="Nombre" name="pt_firstname" value={formData.pt_firstname} onChange={handleChange} error={errors.pt_firstname} />
                  <Field big required label="Apellido" name="pt_lastname" value={formData.pt_lastname} onChange={handleChange} error={errors.pt_lastname} />
                </SimpleGrid>
              </Flex>

              {/* Identificación */}
              <SimpleGrid columns={{ base: 1, sm: 2, md: 3 }} spacing={{ base: 6, md: 10 }} mb={8}>
                <Field mono label="C.I." name="pt_ci" value={formData.pt_ci} onChange={handleChange} onBlur={checkExistingPatient} error={errors.pt_ci}
                  hint={checkingCi ? <Text as="span" color="#6B7773">Buscando…</Text> : cedulaOk(ci) ? <Text as="span" color="#00806B">Cédula válida</Text> : ci.length === 10 ? <Text as="span" color="#A8741A">Revisa los dígitos de la cédula</Text> : null} />

{SEXO_BASE}
{BIRTH}
              </SimpleGrid>

              <Box borderTop="1.5px dashed rgba(22,35,31,0.3)" my={6} />

              {/* Contacto */}
              <SimpleGrid columns={{ base: 1, sm: 2, md: 3 }} spacing={{ base: 6, md: 10 }} mb={8}>
{PHONE}
                <Field label="Correo" name="pt_email" type="email" value={formData.pt_email} onChange={handleChange} error={errors.pt_email} />
                <Field label="Ocupación" name="pt_occupation" value={formData.pt_occupation} onChange={handleChange} error={errors.pt_occupation} />
                <Field label="Dirección" name="pt_address" value={formData.pt_address} onChange={handleChange} error={errors.pt_address} />
                <Field label="Ciudad" name="pt_city" value={formData.pt_city} onChange={handleChange} error={errors.pt_city} />
                <Field required mono label="Fecha de registro" name="date" type="date" value={formData.date} onChange={handleChange} error={errors.date} />
              </SimpleGrid>

              <Box borderTop="1.5px dashed rgba(22,35,31,0.3)" my={6} />

              {/* Consulta: hoja rayada */}
              <SimpleGrid columns={{ base: 1, md: 2 }} spacing={{ base: 6, md: 10 }} mb={8}>
                {[['Razón de consulta', 'pt_consultation_reason'], ['Recomendaciones', 'pt_recommendations']].map(([label, name]) => (
                  <Box key={name}>
                    <Text fontSize="13px" color="#5B6763" mb="2px">{label}</Text>
                    <Textarea name={name} value={formData[name]} onChange={handleChange} rows={5} variant="unstyled" color={INK} fontSize="18px" px={2} resize="vertical"
                      bg="#FFFFFF" borderRadius="4px" border="1px solid rgba(22,35,31,0.12)" borderLeft="3px solid rgba(214,69,69,0.5)" sx={ruled} _focus={{ borderColor: ACCENT }} />
                  </Box>
                ))}
              </SimpleGrid>

              {/* Autorización de datos */}
              <Box border="1.5px dashed" borderColor={errors.pt_data_consent ? RED : 'rgba(22,35,31,0.35)'} borderRadius="10px" p={4} mb={6}>
                <Flex justify="space-between" align="center" wrap="wrap" gap={2} mb={2}>
                  <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="16px">Autorización de datos personales</Text>
                  <Button size="xs" variant="link" color="#00806B" type="button" onClick={() => setShowDataPolicyText((v) => !v)}>
                    {showDataPolicyText ? 'Ocultar detalle' : 'Leer el texto completo'}
                  </Button>
                </Flex>
                <Collapse in={showDataPolicyText} animateOpacity>
                  <Box fontSize="12px" color="#4B5753" bg="#fff" border="1px solid rgba(22,35,31,0.12)" borderRadius="8px" p={3} mb={3} maxH="150px" overflowY="auto">
                    De conformidad con la Ley Orgánica de Protección de Datos Personales (LOPDP) del Ecuador,
                    informamos que los datos personales y de salud visual recolectados en este formulario
                    serán tratados con la finalidad de brindar atención óptica y de salud visual, gestionar
                    su historial clínico, y contactarlo para fines relacionados con su atención (citas,
                    recordatorios, entrega de resultados). Sus datos no serán compartidos con terceros salvo
                    requerimiento legal. Usted puede ejercer sus derechos de acceso, rectificación,
                    actualización, eliminación y oposición sobre sus datos personales en cualquier momento,
                    dirigiéndose a esta óptica.
                  </Box>
                </Collapse>
                <Checkbox
                  isChecked={formData.pt_data_consent}
                  onChange={(e) => {
                    setFormData((prev) => ({ ...prev, pt_data_consent: e.target.checked }));
                    if (errors.pt_data_consent) setErrors((prev) => ({ ...prev, pt_data_consent: null }));
                  }}
                  colorScheme="teal" alignItems="flex-start"
                  sx={{ ".chakra-checkbox__control": { borderColor: "rgba(22,35,31,0.55)", bg: "#fff" }, ".chakra-checkbox__control[data-checked]": { bg: ACCENT, borderColor: ACCENT } }}
                >
                  <Text fontSize="16px">He leído y acepto el tratamiento de mis datos personales conforme a la LOPDP. *</Text>
                </Checkbox>
                {errors.pt_data_consent && <Text fontSize="12px" color={RED} mt={1}>{errors.pt_data_consent}</Text>}
              </Box>

              {/* Pie */}
              <Flex justify="space-between" align="center" wrap="wrap" gap={4} pt={5} borderTop="1px dashed" borderColor="rgba(22,35,31,0.25)">
                <Text fontSize="12px" color={errors.branch_id ? RED : '#6B7773'} maxW="420px">
                  Sucursal: <b>{branchName || (formData.branch_id ? '' : 'sin sucursal asignada a tu usuario')}</b>
                  {errors.branch_id && <> · {errors.branch_id}</>}
                </Text>
{SUBMIT}
              </Flex>

              </Box>

              {/* ===== ESCRITORIO: una sola pantalla ===== */}
              <Box display={{ base: 'none', lg: 'grid' }} flex="1" minH={0}
                gridTemplateColumns="repeat(4, minmax(0, 1fr))" gridTemplateRows="auto auto auto minmax(110px, 1fr) auto"
                columnGap="28px" rowGap="16px">
                {/* Foto + sexo */}
                <Flex gridColumn={1} gridRow="1 / span 2" gap={5} align="flex-start">
                  <Box position="relative" flexShrink={0} mt="4px">
                    <Flex boxSize="132px" align="center" justify="center" borderRadius="12px" bg="#EEF1EE" fontFamily={FONT_HEAD} fontWeight={800} fontSize="44px" color={initials ? INK : 'rgba(22,35,31,0.3)'}
                      sx={{ backgroundImage: `linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK})`,
                        backgroundSize: '14px 2px, 2px 14px, 14px 2px, 2px 14px, 14px 2px, 2px 14px, 14px 2px, 2px 14px',
                        backgroundPosition: 'left top, left top, right top, right top, left bottom, left bottom, right bottom, right bottom', backgroundRepeat: 'no-repeat' }}>
                      {initials || '--'}
                    </Flex>
                    <Flex position="absolute" right="-14px" bottom="-14px" boxSize="54px" borderRadius="full" bg={ACCENT} color="white" direction="column" align="center" justify="center" lineHeight="1" border="3px solid" borderColor={PAPER}>
                      <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="20px">{formData.pt_age !== '' ? formData.pt_age : '--'}</Text>
                      <Text fontSize="9px">{formData.pt_birthdate_approx && formData.pt_age !== '' ? 'aprox.' : 'años'}</Text>
                    </Flex>
                  </Box>
                  <Box pt="8px">{renderSexo(true)}</Box>
                </Flex>

                <Box gridColumn={2} gridRow={1}><Field big required label="Nombre" name="pt_firstname" value={formData.pt_firstname} onChange={handleChange} error={errors.pt_firstname} /></Box>
                <Box gridColumn={3} gridRow={1}><Field big required label="Apellido" name="pt_lastname" value={formData.pt_lastname} onChange={handleChange} error={errors.pt_lastname} /></Box>
                <Box gridColumn={4} gridRow={1}><Field required mono label="Fecha de registro" name="date" type="date" value={formData.date} onChange={handleChange} error={errors.date} /></Box>

                <Box gridColumn={2} gridRow={2}>
                  <Field mono label="C.I." name="pt_ci" value={formData.pt_ci} onChange={handleChange} onBlur={checkExistingPatient} error={errors.pt_ci}
                    hint={checkingCi ? <Text as="span" color="#6B7773">Buscando…</Text> : cedulaOk(ci) ? <Text as="span" color="#00806B">Cédula válida</Text> : ci.length === 10 ? <Text as="span" color="#A8741A">Revisa los dígitos de la cédula</Text> : null} />
                </Box>
                <Box gridColumn={3} gridRow={2}>{BIRTH}</Box>
                <Box gridColumn={4} gridRow={2}>{PHONE}</Box>

                <Box gridColumn={1} gridRow={3}><Field label="Correo" name="pt_email" type="email" value={formData.pt_email} onChange={handleChange} error={errors.pt_email} /></Box>
                <Box gridColumn={2} gridRow={3}><Field label="Ocupación" name="pt_occupation" value={formData.pt_occupation} onChange={handleChange} error={errors.pt_occupation} /></Box>
                <Box gridColumn={3} gridRow={3}><Field label="Dirección" name="pt_address" value={formData.pt_address} onChange={handleChange} error={errors.pt_address} /></Box>
                <Box gridColumn={4} gridRow={3}><Field label="Ciudad" name="pt_city" value={formData.pt_city} onChange={handleChange} error={errors.pt_city} /></Box>

                {/* Hoja rayada: ocupa el alto que sobre */}
                {[['Razón de consulta', 'pt_consultation_reason', '1 / span 2'], ['Recomendaciones', 'pt_recommendations', '3 / span 2']].map(([label, name, col]) => (
                  <Flex key={name} direction="column" gridColumn={col} gridRow={4} minH={0}>
                    <Text fontSize="13px" color="#5B6763" mb="2px">{label}</Text>
                    <Textarea name={name} value={formData[name]} onChange={handleChange} flex="1" minH="96px" variant="unstyled" color={INK} fontSize="17px" px={2} resize="none"
                      bg="#FFFFFF" borderRadius="4px" border="1px solid rgba(22,35,31,0.12)" borderLeft="3px solid rgba(214,69,69,0.5)" sx={ruled} _focus={{ borderColor: ACCENT }} />
                  </Flex>
                ))}

                {/* Pie: autorización + sucursal + guardar */}
                <Box gridColumn="1 / -1" gridRow={5} pt={3} borderTop="1px dashed" borderColor="rgba(22,35,31,0.25)">
                  <Collapse in={showDataPolicyText} animateOpacity>
                    <Box fontSize="12px" color="#4B5753" bg="#fff" border="1px solid rgba(22,35,31,0.12)" borderRadius="8px" p={3} mb={3} maxH="110px" overflowY="auto">
                      De conformidad con la Ley Orgánica de Protección de Datos Personales (LOPDP) del Ecuador,
                      informamos que los datos personales y de salud visual recolectados en este formulario
                      serán tratados con la finalidad de brindar atención óptica y de salud visual, gestionar
                      su historial clínico, y contactarlo para fines relacionados con su atención (citas,
                      recordatorios, entrega de resultados). Sus datos no serán compartidos con terceros salvo
                      requerimiento legal. Usted puede ejercer sus derechos de acceso, rectificación,
                      actualización, eliminación y oposición sobre sus datos personales en cualquier momento,
                      dirigiéndose a esta óptica.
                    </Box>
                  </Collapse>
                  <Flex justify="space-between" align="center" gap={6} wrap="wrap">
                    <Box minW={0} flex="1">
                      <Flex align="center" gap={3} wrap="wrap">
                        <Checkbox
                          isChecked={formData.pt_data_consent}
                          onChange={(e) => {
                            setFormData((prev) => ({ ...prev, pt_data_consent: e.target.checked }));
                            if (errors.pt_data_consent) setErrors((prev) => ({ ...prev, pt_data_consent: null }));
                          }}
                          colorScheme="teal"
                          sx={{ ".chakra-checkbox__control": { borderColor: errors.pt_data_consent ? RED : "rgba(22,35,31,0.55)", bg: "#fff" }, ".chakra-checkbox__control[data-checked]": { bg: ACCENT, borderColor: ACCENT } }}
                        >
                          <Text fontSize="14px">He leído y acepto el tratamiento de mis datos personales conforme a la LOPDP. *</Text>
                        </Checkbox>
                        <Button size="xs" variant="link" color="#00806B" type="button" onClick={() => setShowDataPolicyText((v) => !v)}>
                          {showDataPolicyText ? 'Ocultar' : 'Leer el texto completo'}
                        </Button>
                      </Flex>
                      {errors.pt_data_consent && <Text fontSize="12px" color={RED} mt={1}>{errors.pt_data_consent}</Text>}
                      <Text fontSize="12px" color={errors.branch_id ? RED : '#6B7773'} mt={1}>
                        Sucursal: <b>{branchName || (formData.branch_id ? '' : 'sin sucursal asignada a tu usuario')}</b>
                        {errors.branch_id && <> · {errors.branch_id}</>}
                      </Text>
                    </Box>
                    {SUBMIT}
                  </Flex>
                </Box>
              </Box>

              {/* Sello */}
              {stamped && (
                <Flex position="absolute" inset={0} align="center" justify="center" pointerEvents="none" bg="rgba(241,239,230,0.6)" borderRadius="10px">
                  <Box className="stamp-anim" animation="stampIn .45s cubic-bezier(.3,1.4,.5,1) both" border="6px solid" borderColor={ACCENT} color={ACCENT} borderRadius="12px" px={8} py={3}
                    fontFamily={FONT_HEAD} fontWeight={800} fontSize={{ base: '34px', md: '56px' }} letterSpacing="0.04em" transform="rotate(-12deg)">
                    {existingPatientId ? 'ACTUALIZADO' : 'REGISTRADO'}
                  </Box>
                </Flex>
              )}
            </Box>
          </Box>
        </Box>
      </Box>
    </Box>
  );
};

export default RegisterPatientForm;
