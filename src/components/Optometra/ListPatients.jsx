import { useState, useEffect } from 'react';
import { supabase } from '../../api/supabase';
import {
  Box, Button, Input, Textarea, Select, useToast, Flex, IconButton,
  useColorModeValue, Text, HStack, Spinner,
} from '@chakra-ui/react';
import { useNavigate } from 'react-router-dom';
import {
  Pencil, Trash2, Search as SearchIcon, ChevronLeft, ChevronRight, Users, Eye, Stamp, ArrowLeft,
} from 'lucide-react';
import ConfirmDialog from '../UI/ConfirmDialog';
import SmartHeader from '../header/SmartHeader';
import { useAuth } from '../AuthContext';

const ACCENT = '#00A88E';
const INK = '#16231F';
const RED = '#D64545';
const AMBER = '#F2C94C';
const BRASS = '#C9B26B';
const MANILA = '#EADFB8';
const FONT_HEAD = "'Bricolage Grotesque', 'Segoe UI', system-ui, sans-serif";
const FONT_NUM = "'DM Mono', ui-monospace, Menlo, monospace";
const PAGE_SIZE = 10;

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

const fmtDate = (v) => {
  if (!v) return '';
  const [y, m, d] = String(v).slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : String(v);
};

const folderNo = (id) => `N.º ${String(id).padStart(6, '0')}`;
const initialsOf = (p) => `${(p?.pt_firstname || '').trim()[0] || ''}${(p?.pt_lastname || '').trim()[0] || ''}`.toUpperCase();

// Campo escrito sobre la ficha: en lectura es texto sobre línea punteada; al editar, un input sin caja.
const FileField = ({ label, value, display, editing, onChange, type = 'text', mono, readOnly, big, children }) => (
  <Box minW={0}>
    <Text fontSize="13px" color="#5B6763" mb="2px">{label}</Text>
    {editing && !readOnly ? (
      children || (
        <Input
          type={type} value={value || ''} onChange={(e) => onChange(e.target.value)}
          variant="unstyled" color={INK} px={0} borderRadius={0}
          h={big ? '60px' : '44px'} fontSize={big ? { base: '28px', md: '38px' } : '18px'}
          fontFamily={big ? FONT_HEAD : mono ? FONT_NUM : undefined} fontWeight={big ? 800 : 400}
          letterSpacing={big ? '-0.03em' : undefined}
          borderBottom="2px dotted" borderColor="rgba(22,35,31,0.35)"
          _focus={{ borderColor: ACCENT, borderBottomStyle: 'solid' }}
          style={{ colorScheme: 'light' }}
        />
      )
    ) : (
      <Flex
        align="flex-end" minH={big ? '60px' : '44px'} pb="4px" color={INK} wordBreak="break-word"
        borderBottom="2px dotted" borderColor="rgba(22,35,31,0.22)"
        fontSize={big ? { base: '28px', md: '38px' } : '18px'}
        fontFamily={big ? FONT_HEAD : mono ? FONT_NUM : undefined} fontWeight={big ? 800 : 400}
        letterSpacing={big ? '-0.03em' : undefined} lineHeight="1.15"
      >
        {display || value || <Text as="span" color="rgba(22,35,31,0.3)">—</Text>}
      </Flex>
    )}
  </Box>
);

const ListPatients = () => {
  useFonts();
  const [patients, setPatients] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [branches, setBranches] = useState([]);

  const [selectedPatient, setSelectedPatient] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editableData, setEditableData] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  // Espera un poco antes de buscar, para no disparar una consulta por cada letra
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    fetchBranches();
  }, []);

  useEffect(() => {
    fetchPatients();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, debouncedSearch]);

  const fetchBranches = async () => {
    const { data, error } = await supabase.from('branchs').select('id, name');
    if (!error) setBranches(data || []);
  };

  const fetchPatients = async () => {
    setLoading(true);
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    let query = supabase
      .from('patients')
      .select('*', { count: 'exact' })
      .order('last_visit_at', { ascending: false, nullsFirst: false })
      .order('date', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);

    const term = debouncedSearch.trim();
    if (term) {
      query = query.or(
        `pt_firstname.ilike.%${term}%,pt_lastname.ilike.%${term}%,pt_phone.ilike.%${term}%,pt_ci.ilike.%${term}%`
      );
    }

    const { data, error, count } = await query;
    if (error) {
      toast({ title: 'Error', description: 'No se pudieron cargar los pacientes.', status: 'error' });
    } else {
      setPatients(data || []);
      setTotalCount(count || 0);
    }
    setLoading(false);
  };

  const openDetail = (patient) => {
    setSelectedPatient(patient);
    setEditableData(patient);
    setIsEditing(false);
  };

  const closeDetail = () => {
    setSelectedPatient(null);
    setIsEditing(false);
  };

  const handleFieldChange = (key, value) => {
    setEditableData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    const { id, ...dataToSave } = editableData;
    const { error } = await supabase.from('patients').update(dataToSave).eq('id', selectedPatient.id);
    setIsSaving(false);
    if (error) {
      toast({ title: 'Error', description: 'No se pudo actualizar el paciente.', status: 'error' });
    } else {
      toast({ title: 'Actualizado', description: 'Los datos se guardaron correctamente.', status: 'success' });
      setIsEditing(false);
      setSelectedPatient(editableData);
      fetchPatients();
    }
  };

  const openConfirm = (id) => {
    setSelectedId(id);
    setIsConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    setIsConfirmOpen(false);
    const { error } = await supabase.from('patients').delete().match({ id: selectedId });
    if (error) {
      toast({ title: 'Error', description: 'No se pudo eliminar el paciente.', status: 'error' });
    } else {
      toast({ title: 'Eliminado', description: 'Paciente eliminado correctamente.', status: 'success' });
      closeDetail();
      fetchPatients();
    }
  };

  const handleGoToMeasures = (patientId) => {
    navigate(`/measures-final/${patientId}`);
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

  const moduleSpecificButton = (
    <Button
      onClick={() => handleNavigate('/register-patient')}
      bg={ACCENT}
      color="white"
      size="sm"
      borderRadius="full"
      px={5}
      fontWeight="bold"
      _hover={{ bg: '#00967f' }}
    >
      + Registrar Paciente
    </Button>
  );

  // ---- Colores (conviven con el fondo de la app; carpeta y papel se adaptan al modo) ----
  const FOLDER = useColorModeValue('#00A88E', '#0B8573');
  const FOLDER_DEEP = useColorModeValue('#007F6B', '#06564A');
  const PAPER = useColorModeValue('#FBFBF7', '#F1EFE6');
  const CAB = useColorModeValue('#17453F', '#0C1F1D');
  const CAB_RIM = useColorModeValue('#0F2F2B', '#06100F');
  const rings = useColorModeValue('rgba(0,168,142,0.11)', 'rgba(0,168,142,0.10)');
  const glow = useColorModeValue('rgba(0,168,142,0.10)', 'rgba(0,168,142,0.12)');
  const muted = useColorModeValue('gray.600', 'gray.400');
  const emptyBorder = useColorModeValue('rgba(0,168,142,0.4)', 'rgba(0,168,142,0.35)');

  const branchName = (branchId) => branches.find((b) => String(b.id) === String(branchId))?.name || '';

  const ruled = {
    backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 31px, rgba(96,140,190,0.35) 31px 32px)',
    lineHeight: '32px',
  };

  const stampKey = {
    h: '52px', px: 6, bg: FOLDER, color: 'white', borderRadius: '10px', border: '2px solid', borderColor: FOLDER_DEEP,
    boxShadow: `0 5px 0 ${FOLDER_DEEP}`, fontFamily: FONT_HEAD, fontWeight: 800, letterSpacing: '-0.01em',
    transition: 'transform .08s, box-shadow .08s',
    _hover: { bg: FOLDER, filter: 'brightness(1.07)' },
    _active: { transform: 'translateY(4px)', boxShadow: `0 1px 0 ${FOLDER_DEEP}` },
    _focusVisible: { boxShadow: `0 5px 0 ${FOLDER_DEEP}, 0 0 0 3px ${AMBER}` },
  };

  const p = selectedPatient;
  const view = isEditing ? editableData : p;

  return (
    <Box minHeight="100vh">
      <SmartHeader moduleSpecificButton={moduleSpecificButton} />

      <Box
        py={{ base: 4, md: 6 }} px={{ base: 2, md: 4 }} minH="calc(100vh - 70px)"
        backgroundImage={`radial-gradient(ellipse 60% 50% at 88% 0%, ${glow}, transparent 70%), repeating-radial-gradient(circle at 88% -6%, transparent 0 62px, ${rings} 62px 63px)`}
        backgroundAttachment="fixed"
      >
        <style>{`
          .cab-scroll::-webkit-scrollbar { width: 8px; }
          .cab-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.22); border-radius: 8px; }
          @media (prefers-reduced-motion: reduce) { .folder-item { transition: none !important; } }
        `}</style>

        <Flex maxW="1500px" mx="auto" gap={{ base: 0, lg: 8 }} align="flex-start">
          {/* ================= CABINET ================= */}
          <Flex
            direction="column" flexShrink={0} w={{ base: 'full', lg: '400px' }}
            display={{ base: p ? 'none' : 'flex', lg: 'flex' }}
            h={{ base: 'calc(100vh - 120px)', lg: 'calc(100vh - 118px)' }} minH="520px"
            bg={CAB} border="4px solid" borderColor={CAB_RIM} borderRadius="18px" overflow="hidden"
            boxShadow="0 30px 60px -28px rgba(0,0,0,0.65)"
            position={{ lg: 'sticky' }} top={{ lg: '16px' }}
          >
            {/* Frente del cajón: etiqueta + búsqueda */}
            <Box px={4} pt={4} pb={4} borderBottom="2px solid" borderColor={CAB_RIM} bg="rgba(255,255,255,0.03)">
              <Flex align="center" gap={2} mb={3} color="white">
                <Users size={18} />
                <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="20px" letterSpacing="-0.02em">Pacientes</Text>
                <Text ml="auto" fontFamily={FONT_NUM} fontSize="13px" opacity={0.75}>
                  {totalCount} carpeta{totalCount !== 1 ? 's' : ''}
                </Text>
              </Flex>
              {/* Portaetiqueta metálico */}
              <Box p="5px" borderRadius="6px" bg={BRASS} boxShadow="inset 0 1px 0 rgba(255,255,255,0.45), 0 2px 4px rgba(0,0,0,0.4)">
                <Flex align="center" bg="#F6EFD9" borderRadius="3px" px={3} h="44px" gap={2}>
                  <SearchIcon size={16} color="#7A6E4A" />
                  <Input
                    aria-label="Buscar paciente"
                    placeholder="Nombre, cédula o teléfono"
                    value={search} onChange={(e) => setSearch(e.target.value)}
                    variant="unstyled" color={INK} fontSize="16px" fontFamily={FONT_HEAD} fontWeight={500}
                    _placeholder={{ color: 'rgba(22,35,31,0.4)' }}
                  />
                </Flex>
              </Box>
            </Box>

            {/* Carpetas */}
            <Box className="cab-scroll" flex="1" overflowY="auto" px={4} pt="30px" pb={4}>
              {loading ? (
                <Flex justify="center" py={16}><Spinner color="white" /></Flex>
              ) : patients.length === 0 ? (
                <Text textAlign="center" color="whiteAlpha.700" py={12} fontSize="15px">
                  No hay carpetas{debouncedSearch ? ` para "${debouncedSearch}"` : ''}.
                </Text>
              ) : (
                patients.map((pt, i) => {
                  const sel = p?.id === pt.id;
                  return (
                    <Box
                      key={pt.id} className="folder-item" role="button" tabIndex={0} aria-pressed={sel}
                      onClick={() => openDetail(pt)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(pt); } }}
                      position="relative" cursor="pointer" outline="none"
                      mt={i === 0 ? 0 : '20px'} zIndex={sel ? 3 : 1}
                      ml={sel ? '14px' : 0} mr={sel ? '-6px' : 0}
                      transition="transform .15s, margin .15s"
                      _hover={{ transform: sel ? 'none' : 'translateY(-3px)' }}
                      _focusVisible={{ boxShadow: `0 0 0 3px ${AMBER}`, borderRadius: '8px' }}
                    >
                      {/* Pestaña, escalonada como en un archivador real */}
                      <Flex
                        position="absolute" top="-17px" left={`${(i % 3) * 30 + 6}%`} h="18px" px={3} align="center"
                        bg={sel ? FOLDER : MANILA} color={sel ? 'white' : '#6B5E34'} borderTopRadius="7px"
                        fontFamily={FONT_NUM} fontSize="11px" fontWeight={500}
                      >
                        {folderNo(pt.id)}
                      </Flex>
                      <Flex
                        bg={sel ? PAPER : MANILA} borderRadius="3px 10px 10px 10px" px={3} py="10px" align="center" gap={3}
                        borderLeft="5px solid" borderLeftColor={sel ? FOLDER : '#CDBF8E'}
                        boxShadow="0 3px 6px -3px rgba(0,0,0,0.55)"
                      >
                        <Flex
                          boxSize="40px" flexShrink={0} align="center" justify="center" borderRadius="8px"
                          bg="rgba(22,35,31,0.08)" color={INK} fontFamily={FONT_HEAD} fontWeight={800} fontSize="16px"
                        >
                          {initialsOf(pt) || '··'}
                        </Flex>
                        <Box flex="1" minW={0}>
                          <Text noOfLines={1} color={INK} fontFamily={FONT_HEAD} fontWeight={800} fontSize="16px" letterSpacing="-0.01em">
                            {pt.pt_firstname} {pt.pt_lastname}
                          </Text>
                          <Text noOfLines={1} color="#5B6763" fontFamily={FONT_NUM} fontSize="12px">
                            {pt.pt_ci || 'Sin C.I.'}{pt.pt_phone ? ` · ${pt.pt_phone}` : ''}
                          </Text>
                        </Box>
                        {pt.pt_age !== null && pt.pt_age !== undefined && pt.pt_age !== '' && (
                          <Flex
                            flexShrink={0} direction="column" align="center" justify="center" lineHeight="1" boxSize="38px" borderRadius="full"
                            bg={ACCENT} color="white"
                          >
                            <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="15px">{pt.pt_age}</Text>
                            <Text fontSize="8px">años</Text>
                          </Flex>
                        )}
                      </Flex>
                    </Box>
                  );
                })
              )}
            </Box>

            {/* Manija del cajón = paginación */}
            <Flex align="center" justify="space-between" px={4} py={3} borderTop="2px solid" borderColor={CAB_RIM} bg="rgba(0,0,0,0.18)" gap={3}>
              <IconButton
                icon={<ChevronLeft size={18} />} aria-label="Cajón anterior" size="sm" borderRadius="full"
                bg="rgba(255,255,255,0.12)" color="white" _hover={{ bg: 'rgba(255,255,255,0.22)' }}
                isDisabled={page <= 1} onClick={() => setPage((x) => Math.max(1, x - 1))}
              />
              <Box textAlign="center">
                <Box mx="auto" mb="6px" w="70px" h="7px" borderRadius="full" bg={BRASS} boxShadow="inset 0 1px 0 rgba(255,255,255,0.5), 0 2px 3px rgba(0,0,0,0.5)" />
                <Text color="white" fontFamily={FONT_NUM} fontSize="13px">Cajón {page} de {totalPages}</Text>
              </Box>
              <IconButton
                icon={<ChevronRight size={18} />} aria-label="Cajón siguiente" size="sm" borderRadius="full"
                bg="rgba(255,255,255,0.12)" color="white" _hover={{ bg: 'rgba(255,255,255,0.22)' }}
                isDisabled={page >= totalPages} onClick={() => setPage((x) => Math.min(totalPages, x + 1))}
              />
            </Flex>
          </Flex>

          {/* ================= FICHA ================= */}
          <Box flex="1" minW={0} display={{ base: p ? 'block' : 'none', lg: 'block' }}>
            {!p ? (
              <Flex
                direction="column" align="center" justify="center" textAlign="center" gap={4}
                minH={{ lg: 'calc(100vh - 118px)' }} border="2px dashed" borderColor={emptyBorder}
                borderRadius="20px" p={8}
              >
                <Box position="relative" w="170px" h="120px" aria-hidden="true">
                  <Box position="absolute" left="14px" top="0" w="70px" h="22px" bg={FOLDER} borderTopRadius="8px" />
                  <Box position="absolute" left={0} right={0} top="16px" bottom={0} bg={FOLDER} borderRadius="4px 14px 14px 14px" boxShadow="0 18px 30px -16px rgba(0,0,0,0.55)" />
                  <Box position="absolute" left="8px" right="8px" top="26px" bottom="6px" bg={PAPER} borderRadius="6px" />
                  <Box position="absolute" left="8px" right="8px" top="44px" bottom={0} bg={FOLDER} opacity={0.92} borderRadius="0 0 12px 12px" transform="skewY(-3deg)" transformOrigin="left" />
                </Box>
                <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="26px" letterSpacing="-0.02em">Abre una carpeta del cabinet</Text>
                <Text maxW="360px" color={muted} fontSize="15px">
                  Elige un paciente de la izquierda para ver su ficha, editarla o pasar a sus medidas. Si no lo ves, búscalo por nombre, cédula o teléfono.
                </Text>
              </Flex>
            ) : (
              <Box position="relative" pt="38px">
                <Button
                  display={{ base: 'inline-flex', lg: 'none' }} size="sm" variant="ghost" leftIcon={<ArrowLeft size={16} />}
                  position="absolute" top="-4px" left={0} onClick={closeDetail}
                >
                  Volver al cabinet
                </Button>
                {/* Pestaña con el número de carpeta */}
                <Flex position="absolute" top="0" left="26px" h="40px" px={5} align="center" bg={FOLDER} color="white" borderTopRadius="14px" fontFamily={FONT_HEAD} fontWeight={800} fontSize="15px" display={{ base: 'none', lg: 'flex' }}>
                  {folderNo(p.id)}
                </Flex>
                <Box bg={FOLDER} borderRadius={{ base: '20px', lg: '4px 20px 20px 20px' }} p={{ base: 2, md: 3 }} mt={{ base: 2, lg: 0 }} boxShadow="0 30px 60px -28px rgba(0,0,0,0.6)">
                  <Box position="relative" bg={PAPER} color={INK} borderRadius="10px" px={{ base: 5, md: 12 }} pt={{ base: 8, md: 12 }} pb={{ base: 6, md: 9 }}>
                    {/* Clip */}
                    <Box position="absolute" top="-16px" left={{ base: 'auto', md: '44%' }} right={{ base: '40px', md: 'auto' }} aria-hidden="true">
                      <svg width="30" height="74" viewBox="0 0 30 74" fill="none" stroke="#8D9692" strokeWidth="3" strokeLinecap="round"><path d="M9 20V56a6 6 0 0012 0V12a9 9 0 00-18 0v46a14 14 0 0028 0V24" /></svg>
                    </Box>

                    {/* Foto + nombre */}
                    <Flex gap={{ base: 4, md: 8 }} align="center" direction={{ base: 'column', sm: 'row' }} mb={9} mt={2}>
                      <Box position="relative" flexShrink={0}>
                        <Flex
                          boxSize={{ base: '112px', md: '140px' }} align="center" justify="center" borderRadius="12px" bg="#EEF1EE"
                          fontFamily={FONT_HEAD} fontWeight={800} fontSize={{ base: '38px', md: '50px' }} color={INK}
                          sx={{
                            backgroundImage: `linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK}), linear-gradient(${INK},${INK})`,
                            backgroundSize: '14px 2px, 2px 14px, 14px 2px, 2px 14px, 14px 2px, 2px 14px, 14px 2px, 2px 14px',
                            backgroundPosition: 'top left, top left, top right, top right, bottom left, bottom left, bottom right, bottom right',
                            backgroundRepeat: 'no-repeat',
                          }}
                        >
                          {initialsOf(view) || '··'}
                        </Flex>
                        <Flex position="absolute" right="-14px" bottom="-14px" boxSize="58px" borderRadius="full" bg={ACCENT} color="white" direction="column" align="center" justify="center" lineHeight="1" border="3px solid" borderColor={PAPER}>
                          <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="22px">{p.pt_age !== null && p.pt_age !== undefined && p.pt_age !== '' ? p.pt_age : '--'}</Text>
                          <Text fontSize="10px">años</Text>
                        </Flex>
                      </Box>
                      <Box flex="1" w="full" display="grid" gridTemplateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={{ base: 4, md: 10 }}>
                        <FileField big label="Nombre" value={view.pt_firstname} editing={isEditing} onChange={(v) => handleFieldChange('pt_firstname', v)} />
                        <FileField big label="Apellido" value={view.pt_lastname} editing={isEditing} onChange={(v) => handleFieldChange('pt_lastname', v)} />
                      </Box>
                    </Flex>

                    {/* Identificación */}
                    <Box display="grid" gridTemplateColumns={{ base: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)' }} gap={{ base: 6, md: 10 }} mb={8}>
                      <FileField mono label="C.I." value={view.pt_ci} editing={isEditing} onChange={(v) => handleFieldChange('pt_ci', v)} />
                      <FileField label="Sexo" value={view.sexo} editing={isEditing} onChange={(v) => handleFieldChange('sexo', v)}>
                        <HStack spacing={2} role="group" aria-label="Sexo" h="44px">
                          {['Femenino', 'Masculino'].map((s) => {
                            const on = editableData.sexo === s;
                            return (
                              <Box
                                as="button" key={s} type="button" aria-pressed={on} onClick={() => handleFieldChange('sexo', on ? '' : s)}
                                px={4} h="38px" borderRadius="full" fontSize="15px" fontWeight={500} border="2px solid"
                                borderColor={on ? ACCENT : 'rgba(22,35,31,0.3)'} bg={on ? ACCENT : 'transparent'} color={on ? 'white' : INK}
                              >
                                {s}
                              </Box>
                            );
                          })}
                        </HStack>
                      </FileField>
                      <FileField mono label="Fecha de nacimiento" type="date" value={view.pt_birthdate} display={fmtDate(view.pt_birthdate)} editing={isEditing} onChange={(v) => handleFieldChange('pt_birthdate', v)} />
                    </Box>

                    <Box borderTop="1px dashed" borderColor="rgba(22,35,31,0.25)" mb={8} />

                    {/* Contacto */}
                    <Box display="grid" gridTemplateColumns={{ base: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)' }} gap={{ base: 6, md: 10 }} mb={8}>
                      <FileField mono label="Teléfono" value={view.pt_phone} editing={isEditing} onChange={(v) => handleFieldChange('pt_phone', v)} />
                      <FileField label="Correo" value={view.pt_email} editing={isEditing} onChange={(v) => handleFieldChange('pt_email', v)} />
                      <FileField label="Ocupación" value={view.pt_occupation} editing={isEditing} onChange={(v) => handleFieldChange('pt_occupation', v)} />
                      <FileField label="Dirección" value={view.pt_address} editing={isEditing} onChange={(v) => handleFieldChange('pt_address', v)} />
                      <FileField label="Ciudad" value={view.pt_city} editing={isEditing} onChange={(v) => handleFieldChange('pt_city', v)} />
                      <FileField label="Sucursal" value={view.branch_id} display={branchName(view.branch_id)} editing={isEditing} onChange={(v) => handleFieldChange('branch_id', v)}>
                        <Select
                          value={editableData.branch_id || ''} onChange={(e) => handleFieldChange('branch_id', e.target.value)}
                          variant="unstyled" h="44px" fontSize="18px" color={INK} borderRadius={0}
                          borderBottom="2px dotted" borderColor="rgba(22,35,31,0.35)" _focus={{ borderColor: ACCENT, borderBottomStyle: 'solid' }}
                          sx={{ option: { color: INK, background: '#fff' } }}
                        >
                          <option value="">Seleccione...</option>
                          {branches.map((b) => (<option key={b.id} value={b.id}>{b.name}</option>))}
                        </Select>
                      </FileField>
                      <FileField mono label="Fecha de registro" type="date" value={view.date} display={fmtDate(view.date)} editing={isEditing} onChange={(v) => handleFieldChange('date', v)} />
                      <FileField mono label="Última visita" readOnly value={view.last_visit_at} display={fmtDate(view.last_visit_at)} />
                    </Box>

                    <Box borderTop="1px dashed" borderColor="rgba(22,35,31,0.25)" mb={8} />

                    {/* Hoja rayada */}
                    <Box display="grid" gridTemplateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={{ base: 6, md: 10 }} mb={9}>
                      {[['Razón de consulta', 'pt_consultation_reason'], ['Recomendaciones', 'pt_recommendations']].map(([label, key]) => (
                        <Box key={key}>
                          <Text fontSize="13px" color="#5B6763" mb="2px">{label}</Text>
                          {isEditing ? (
                            <Textarea
                              value={editableData[key] || ''} onChange={(e) => handleFieldChange(key, e.target.value)} rows={5}
                              variant="unstyled" color={INK} fontSize="18px" px={2} resize="vertical" bg="#FFFFFF" borderRadius="4px"
                              border="1px solid rgba(22,35,31,0.12)" borderLeft="3px solid rgba(214,69,69,0.5)" sx={ruled} _focus={{ borderColor: ACCENT }}
                            />
                          ) : (
                            <Box
                              minH="164px" px={2} fontSize="18px" bg="#FFFFFF" borderRadius="4px" whiteSpace="pre-wrap"
                              border="1px solid rgba(22,35,31,0.12)" borderLeft="3px solid rgba(214,69,69,0.5)" sx={ruled}
                            >
                              {p[key] || <Text as="span" color="rgba(22,35,31,0.3)">—</Text>}
                            </Box>
                          )}
                        </Box>
                      ))}
                    </Box>

                    {/* Pie */}
                    <Flex justify="space-between" align="center" wrap="wrap" gap={4} pt={5} borderTop="1px dashed" borderColor="rgba(22,35,31,0.25)">
                      <Button variant="ghost" color={RED} leftIcon={<Trash2 size={16} />} _hover={{ bg: 'rgba(214,69,69,0.1)' }} onClick={() => openConfirm(p.id)}>
                        Eliminar
                      </Button>
                      <HStack spacing={4} wrap="wrap" justify="flex-end">
                        {isEditing ? (
                          <>
                            <Button variant="outline" h="52px" px={6} borderColor="rgba(22,35,31,0.35)" color={INK} _hover={{ bg: 'rgba(0,0,0,0.05)' }} onClick={() => { setIsEditing(false); setEditableData(p); }}>
                              Cancelar
                            </Button>
                            <Button {...stampKey} leftIcon={<Stamp size={20} />} onClick={handleSave} isLoading={isSaving} loadingText="Guardando...">
                              Guardar cambios
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button variant="outline" h="52px" px={6} borderColor="rgba(22,35,31,0.35)" color={INK} leftIcon={<Eye size={18} />} _hover={{ bg: 'rgba(0,0,0,0.05)' }} onClick={() => handleGoToMeasures(p.id)}>
                              Ver medidas
                            </Button>
                            <Button {...stampKey} leftIcon={<Pencil size={18} />} onClick={() => { setEditableData(p); setIsEditing(true); }}>
                              Editar ficha
                            </Button>
                          </>
                        )}
                      </HStack>
                    </Flex>
                  </Box>
                </Box>
              </Box>
            )}
          </Box>
        </Flex>
      </Box>

      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={handleConfirmDelete}
        title="¿Eliminar paciente?"
        body="Esta acción no se puede deshacer. ¿Está seguro de que desea eliminar este paciente?"
      />
    </Box>
  );
};

export default ListPatients;
