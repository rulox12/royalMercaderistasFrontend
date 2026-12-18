import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import * as XLSX from 'xlsx';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Container,
  FormControl,
  FormControlLabel,
  FormGroup,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { Layout as DashboardLayout } from 'src/layouts/dashboard/layout';
import { getMercaderistasReport, getReportFilters } from 'src/services/mercaderistasReportService';

const reportOptions = [
  { id: 'Ventas', description: 'Unidades y valor vendido' },
  { id: 'Ventas reales', description: 'Unidades y valor de venta real' },
  { id: 'Averías', description: 'Unidades, valor y % sobre ventas' },
  { id: 'Lotes', description: 'Unidades registradas en LOTE' },
  { id: 'Pedidos', description: 'Unidades y valor solicitado' },
  { id: 'Recibidos', description: 'Unidades, valor y % sobre pedidos' },
  { id: 'Observaciones', description: 'Comentarios y novedades' },
  { id: 'Pedido vs. recibido', description: 'Comparativo de cantidades' },
  { id: 'Pedido real vs. recibido', description: 'Comparativo contra venta real' }
];

const initialReportTypes = ['Ventas', 'Ventas reales', 'Averías'];

const metricLabels = {
  date: 'Fecha',
  dimensionName: 'Detalle',
  productName: 'Producto',
  sku: 'SKU',
  categoryName: 'Categoría',
  shopName: 'Local',
  cityName: 'Ciudad',
  platformName: 'Plataforma',
  merchandiserName: 'Mercaderista',
  salesUnits: 'Unid. ventas',
  salesValue: '$ ventas',
  realSalesUnits: 'Unid. ventas reales',
  damageUnits: 'Unid. avería',
  damageValue: '$ avería',
  damagePercent: '% averías / ventas',
  lotUnits: 'Unid. LOTE',
  orderedUnits: 'Unid. pedidos',
  orderedValue: '$ pedidos',
  realOrderedUnits: 'Unid. pedido real',
  realOrderedValue: '$ pedido real',
  receivedUnits: 'Unid. recibidos',
  receivedValue: '$ recibidos',
  receivedPercent: '% recibidos / pedidos',
  salesProfit: '$ rentabilidad',
  observations: 'Observaciones'
};

const reportMetricKeys = {
  Ventas: ['salesUnits', 'salesValue'],
  'Ventas reales': ['realSalesUnits'],
  Averías: ['damageUnits', 'damageValue', 'damagePercent'],
  Lotes: ['lotUnits'],
  Pedidos: ['orderedUnits', 'orderedValue'],
  Recibidos: ['receivedUnits', 'receivedValue', 'receivedPercent'],
  Observaciones: ['observations'],
  'Pedido vs. recibido': ['orderedUnits', 'orderedValue', 'receivedUnits', 'receivedValue', 'receivedPercent'],
  'Pedido real vs. recibido': ['realOrderedUnits', 'realOrderedValue', 'receivedUnits', 'receivedValue', 'receivedPercent']
};

const measurementKeyTypes = {
  units: ['salesUnits', 'realSalesUnits', 'damageUnits', 'lotUnits', 'orderedUnits', 'realOrderedUnits', 'receivedUnits'],
  values: ['salesValue', 'damageValue', 'orderedValue', 'realOrderedValue', 'receivedValue', 'salesProfit'],
  percentages: ['damagePercent', 'receivedPercent']
};

const toId = (value) => String(value?._id || value || '');

const getOutputRows = (rows, reportTypes, measures, detail, presentation) => {
  const metricKeys = [...new Set(reportTypes.flatMap((type) => reportMetricKeys[type] || []))]
    .filter((key) => {
      if (measurementKeyTypes.units.includes(key)) return measures.includes('Unidades');
      if (measurementKeyTypes.values.includes(key)) return measures.includes('Valores en pesos');
      if (measurementKeyTypes.percentages.includes(key)) return measures.includes('Porcentajes e indicadores');
      return true;
    });
  const dimensionKeys = presentation === 'detailed'
    ? ['date', 'productName', 'sku', 'categoryName', 'shopName', 'cityName', 'platformName', 'merchandiserName']
    : [...(presentation === 'period' ? ['period'] : []), 'dimensionName'];
  const headers = [...dimensionKeys, ...metricKeys].map((key) => ({
    key,
    label: key === 'dimensionName' ? detail : (key === 'period' ? 'Fecha' : metricLabels[key])
  }));
  const outputRows = rows.map((row) => Object.fromEntries(headers.map(({ key, label }) => {
    const value = row[key];
    return [label, key === 'observations' && Array.isArray(value)
      ? value.filter(Boolean).join(' | ')
      : (value ?? '')];
  })));

  return { headers, outputRows };
};

const getDefaultCycle = () => {
  const today = new Date();
  const start = today.getDate() >= 26
    ? new Date(today.getFullYear(), today.getMonth(), 26)
    : new Date(today.getFullYear(), today.getMonth() - 1, 26);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 25);
  const toDateInput = (date) => [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');

  return { startDate: toDateInput(start), endDate: toDateInput(end) };
};

const Page = () => {
  const [defaultCycle] = useState(getDefaultCycle);
  const [platforms, setPlatforms] = useState([]);
  const [cities, setCities] = useState([]);
  const [shops, setShops] = useState([]);
  const [products, setProducts] = useState([]);
  const [users, setUsers] = useState([]);
  const [catalogError, setCatalogError] = useState('');
  const [loadingCatalogs, setLoadingCatalogs] = useState(true);
  const [reportTypes, setReportTypes] = useState(initialReportTypes);
  const [measures, setMeasures] = useState(['Unidades', 'Valores en pesos']);
  const [startDate, setStartDate] = useState(defaultCycle.startDate);
  const [endDate, setEndDate] = useState(defaultCycle.endDate);
  const [platform, setPlatform] = useState('');
  const [city, setCity] = useState('');
  const [shop, setShop] = useState('');
  const [product, setProduct] = useState('');
  const [merchandiser, setMerchandiser] = useState('');
  const [detail, setDetail] = useState('product');
  const [sheetLayout, setSheetLayout] = useState('consolidated');
  const [presentation, setPresentation] = useState('accumulated');
  const [notification, setNotification] = useState('');
  const [reportError, setReportError] = useState('');
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportData, setReportData] = useState(null);
  const [outputHeaders, setOutputHeaders] = useState([]);
  const [outputRows, setOutputRows] = useState([]);

  useEffect(() => {
    let active = true;
    const loadCatalogs = async () => {
      setLoadingCatalogs(true);
      setCatalogError('');
      try {
        const filterData = await getReportFilters();
        if (!active) return;
        setPlatforms(filterData.platforms || []);
        setCities(filterData.cities || []);
        setShops(filterData.shops || []);
        setProducts(filterData.products || []);
        setUsers(filterData.merchandisers || []);
      } catch (error) {
        if (active) {
          setCatalogError(error.response?.data?.error || 'No se pudieron cargar los filtros desde el API.');
        }
      } finally {
        if (active) setLoadingCatalogs(false);
      }
    };

    loadCatalogs();
    return () => { active = false; };
  }, []);

  const visibleShops = useMemo(() => shops.filter((item) => {
    const matchesPlatform = !platform || toId(item.platformId) === platform;
    const matchesCity = !city || toId(item.cityId) === city;
    return matchesPlatform && matchesCity;
  }), [shops, platform, city]);

  useEffect(() => {
    if (shop && !visibleShops.some((item) => toId(item) === shop)) setShop('');
  }, [shop, visibleShops]);

  const getCatalogName = (items, id, labelField = 'name') => (
    items.find((item) => toId(item) === id)?.[labelField] || 'Todos'
  );
  const selectedPlatform = platform ? getCatalogName(platforms, platform) : 'Todos';
  const selectedCity = city ? getCatalogName(cities, city) : 'Todas';
  const selectedShop = shop ? getCatalogName(shops, shop) : 'Todos';
  const selectedProduct = product
    ? getCatalogName(products, product, 'displayName')
    : 'Todos';
  const selectedMerchandiser = merchandiser
    ? `${getCatalogName(users, merchandiser, 'name')} ${users.find((item) => toId(item) === merchandiser)?.surname || ''}`.trim()
    : 'Todos';
  const detailLabels = {
    total: 'Consolidado total',
    product: 'Producto / SKU',
    shop: 'Local',
    merchandiser: 'Mercaderista',
    city: 'Ciudad',
    platform: 'Plataforma',
    category: 'Categoría'
  };
  const layoutLabels = {
    consolidated: 'Una hoja consolidada',
    shop: 'Una hoja por local',
    category: 'Una hoja por categoría'
  };
  const presentationLabels = {
    accumulated: 'Acumulado',
    period: 'Por período',
    detailed: 'Detalle sin consolidar'
  };
  const selectedSummary = useMemo(
    () => reportTypes.length ? reportTypes.join(', ') : 'Sin indicadores seleccionados',
    [reportTypes]
  );

  const updateSelection = (value, selection, setSelection) => {
    setSelection(selection.includes(value)
      ? selection.filter((item) => item !== value)
      : [...selection, value]);
  };

  const getConfiguration = () => ({
    reportTypes,
    measures,
    startDate,
    endDate,
    platform,
    city,
    shop,
    product,
    merchandiser,
    detail,
    sheetLayout,
    presentation
  });

  const saveConfiguration = () => {
    const savedConfigurations = JSON.parse(localStorage.getItem('reportConfigurations') || '[]');
    const name = window.prompt('Nombre para esta configuración:', 'Reporte mensual mercaderistas');
    if (!name?.trim()) return;

    localStorage.setItem('reportConfigurations', JSON.stringify([
      ...savedConfigurations.filter((item) => item.name !== name.trim()),
      { name: name.trim(), configuration: getConfiguration() }
    ]));
    setNotification(`Configuración "${name.trim()}" guardada en este navegador.`);
  };

  const loadConfiguration = () => {
    const savedConfigurations = JSON.parse(localStorage.getItem('reportConfigurations') || '[]');
    if (!savedConfigurations.length) {
      setNotification('Aún no tienes configuraciones guardadas.');
      return;
    }

    const names = savedConfigurations.map((item, index) => `${index + 1}. ${item.name}`).join('\n');
    const selected = window.prompt(`Escribe el número de la configuración:\n${names}`, '1');
    const index = Number(selected) - 1;
    if (!Number.isInteger(index) || index < 0 || index >= savedConfigurations.length) return;

    const configuration = savedConfigurations[index].configuration;
    setReportTypes(configuration.reportTypes);
    setMeasures(configuration.measures);
    setStartDate(configuration.startDate);
    setEndDate(configuration.endDate);
    setPlatform(platforms.some((item) => toId(item) === configuration.platform) ? configuration.platform : '');
    setCity(cities.some((item) => toId(item) === configuration.city) ? configuration.city : '');
    setShop(shops.some((item) => toId(item) === configuration.shop) ? configuration.shop : '');
    setProduct(products.some((item) => toId(item) === configuration.product) ? configuration.product : '');
    setMerchandiser(users.some((item) => toId(item) === configuration.merchandiser) ? configuration.merchandiser : '');
    setDetail({
      'Producto / SKU': 'product',
      Local: 'shop',
      Mercaderista: 'merchandiser',
      Ciudad: 'city',
      Plataforma: 'platform',
      Categoría: 'category'
    }[configuration.detail] || configuration.detail || 'product');
    setSheetLayout({
      'Una hoja consolidada': 'consolidated',
      'Una hoja por local': 'shop',
      'Una hoja por categoría': 'category'
    }[configuration.sheetLayout] || configuration.sheetLayout || 'consolidated');
    setPresentation({
      Acumulado: 'accumulated',
      'Por período': 'period',
      'Detalle sin consolidar': 'detailed'
    }[configuration.presentation] || configuration.presentation || 'accumulated');
    setNotification(`Configuración "${savedConfigurations[index].name}" cargada.`);
  };

  const generateWorkbook = async () => {
    if (!reportTypes.length) {
      setNotification('Selecciona al menos un indicador para generar el reporte.');
      return;
    }
    if (!startDate || !endDate || startDate > endDate) {
      setReportError('Selecciona un rango de fechas válido.');
      return;
    }

    setLoadingReport(true);
    setReportError('');
    try {
      const report = await getMercaderistasReport({
        startDate,
        endDate,
        ...(platform ? { platformId: platform } : {}),
        ...(city ? { cityId: city } : {}),
        ...(shop ? { shopId: shop } : {}),
        ...(product ? { productId: product } : {}),
        ...(merchandiser ? { merchandiserId: merchandiser } : {}),
        groupBy: detail,
        presentation,
        sheetLayout
      });
      const rows = report.rows || [];
      const { headers, outputRows: dataRows } = getOutputRows(rows, reportTypes, measures, detailLabels[detail], presentation);
      setReportData(report);
      setOutputHeaders(headers);
      setOutputRows(dataRows);

      const workbook = XLSX.utils.book_new();
      const generatedAt = new Intl.DateTimeFormat('es-CO', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: 'America/Bogota'
      }).format(new Date(report.generatedAt));
      const definitions = {
        Ventas: 'Unidades VENT y valor calculado como VENT × precio de venta.',
        'Ventas reales': 'Unidades reales cargadas para el local y el rango exacto del reporte.',
        Averías: 'Unidades AVER; valor AVER × precio de venta; porcentaje sobre el valor de ventas.',
        Lotes: 'Suma numérica de las unidades informadas en el campo LOTE de los detalles de órdenes.',
        Pedidos: 'Unidades PEDI y valor calculado como PEDI × precio de venta.',
        Recibidos: 'Unidades RECI; porcentaje calculado como RECI / PEDI.',
        Observaciones: 'Comentarios capturados en la orden.',
        'Pedido vs. recibido': 'Comparación de cantidades y valores PEDI frente a RECI.',
        'Pedido real vs. recibido': 'Comparación de cantidades y valores PEDI_REAL frente a RECI.'
      };
      const summaryRows = [
        ['Resumen del reporte'],
        ['Generado', generatedAt],
        ['Desde', startDate],
        ['Hasta', endDate],
        ['Plataforma', selectedPlatform],
        ['Ciudad', selectedCity],
        ['Local', selectedShop],
        ['Producto / SKU', selectedProduct],
        ['Mercaderista', selectedMerchandiser],
        ['Nivel de detalle', detailLabels[detail]],
        ['Indicadores', selectedSummary],
        ['Medidas', measures.join(', ') || 'Ninguna'],
        ['Presentación', presentationLabels[presentation]],
        ['Organización', layoutLabels[sheetLayout]],
        ['Filas obtenidas', rows.length],
        ['Ventas reales', report.realSalesAvailable
          ? 'Se encontraron registros para este rango; no son atribuibles a mercaderista ni a períodos diarios.'
          : 'No hay registros de ventas reales con el mismo rango y filtros.']
      ];
      reportTypes.forEach((type) => summaryRows.push([`Definición: ${type}`, definitions[type]]));
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(summaryRows), 'Resumen del reporte');

      const usedSheetNames = new Set(['Resumen del reporte']);
      const appendDataSheet = (sheetName, selectedRows) => {
        const selectedRowSet = new Set(selectedRows);
        const sheetRows = dataRows.filter((_, index) => selectedRowSet.has(rows[index]));
        const safeBaseName = sheetName.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Datos';
        let safeName = safeBaseName;
        let suffix = 2;
        while (usedSheetNames.has(safeName)) {
          const suffixText = ` ${suffix}`;
          safeName = `${safeBaseName.slice(0, 31 - suffixText.length)}${suffixText}`;
          suffix += 1;
        }
        usedSheetNames.add(safeName);
        const worksheet = sheetRows.length
          ? XLSX.utils.json_to_sheet(sheetRows)
          : XLSX.utils.aoa_to_sheet([headers.map((header) => header.label), ['Sin resultados para los filtros seleccionados']]);
        XLSX.utils.book_append_sheet(workbook, worksheet, safeName);
      };

      if (sheetLayout === 'consolidated') {
        appendDataSheet('Datos', rows);
      } else {
        const field = sheetLayout === 'shop' ? 'shopName' : 'categoryName';
        const groups = new Map();
        rows.forEach((row) => {
          const name = row[field] || (sheetLayout === 'shop' ? 'Local sin nombre' : 'Categoría sin nombre');
          if (!groups.has(name)) groups.set(name, []);
          groups.get(name).push(row);
        });
        if (!groups.size) {
          appendDataSheet(sheetLayout === 'shop' ? 'Local' : 'Categoría', []);
        } else {
          groups.forEach((selectedRows, name) => appendDataSheet(name, selectedRows));
        }
      }

      XLSX.writeFile(workbook, 'reporte_mercaderistas.xlsx');
      setNotification(rows.length
        ? `Reporte generado con ${rows.length.toLocaleString('es-CO')} filas reales.`
        : 'Consulta completada: no hay datos para los filtros seleccionados.');
    } catch (error) {
      setReportError(error.response?.data?.error || error.message || 'No se pudo generar el reporte.');
    } finally {
      setLoadingReport(false);
    }
  };

  return (
    <>
      <Head>
        <title>Constructor de reportes</title>
      </Head>
      <Box component="main"
sx={{ flexGrow: 1, py: 4 }}>
        <Container maxWidth="xl">
          <Stack spacing={3}>
            <Stack
              alignItems={{ xs: 'flex-start', md: 'center' }}
              direction={{ xs: 'column', md: 'row' }}
              justifyContent="space-between"
              spacing={2}
            >
              <Box>
                <Typography variant="h4">Exportar datos</Typography>
                <Typography color="text.secondary"
sx={{ mt: 0.5 }}>
                  Configura reportes de mercaderistas y descárgalos en Excel.
                </Typography>
              </Box>
              <Stack direction="row"
spacing={1}>
                <Button startIcon={<FolderOpenOutlinedIcon />}
onClick={loadConfiguration}>
                  Mis plantillas
                </Button>
                <Button startIcon={<SaveOutlinedIcon />}
onClick={saveConfiguration}
variant="outlined">
                  Guardar configuración
                </Button>
              </Stack>
            </Stack>

            <Alert severity="info"
icon={<InfoOutlinedIcon />}>
              Los filtros se cargan desde el API. Al generar, consulta las órdenes del período y descarga un Excel con los resultados y el resumen aplicado.
            </Alert>
            {catalogError && <Alert severity="error">{catalogError}</Alert>}
            {reportError && <Alert severity="error">{reportError}</Alert>}

            <Card>
              <CardContent>
                <Stack spacing={2.5}>
                  <Box>
                    <Chip color="primary"
label="1"
size="small"
sx={{ mr: 1 }} />
                    <Typography component="span"
variant="h6">Define el alcance</Typography>
                    <Typography color="text.secondary"
variant="body2"
sx={{ ml: 4 }}>
                      El período predeterminado sigue el ciclo del 26 al 25.
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
                    <TextField label="Fecha de inicio"
type="date"
value={startDate}
onChange={(event) => setStartDate(event.target.value)}
InputLabelProps={{ shrink: true }} />
                    <TextField label="Fecha de fin"
type="date"
value={endDate}
onChange={(event) => setEndDate(event.target.value)}
InputLabelProps={{ shrink: true }} />
                    <FormControl>
                      <InputLabel shrink>Plataforma</InputLabel>
                      <Select label="Plataforma"
displayEmpty
value={platform}
disabled={loadingCatalogs}
onChange={(event) => setPlatform(event.target.value)}>
                        <MenuItem value=""><em>Todas</em></MenuItem>
                        {platforms.map((option) => <MenuItem key={toId(option)}
value={toId(option)}>{option.name}</MenuItem>)}
                      </Select>
                    </FormControl>
                    <FormControl>
                      <InputLabel shrink>Ciudad</InputLabel>
                      <Select label="Ciudad"
displayEmpty
value={city}
disabled={loadingCatalogs}
onChange={(event) => setCity(event.target.value)}>
                        <MenuItem value=""><em>Todas</em></MenuItem>
                        {cities.map((option) => <MenuItem key={toId(option)}
value={toId(option)}>{option.name}</MenuItem>)}
                      </Select>
                    </FormControl>
                    <FormControl>
                      <InputLabel shrink>Local</InputLabel>
                      <Select label="Local"
displayEmpty
value={shop}
disabled={loadingCatalogs}
onChange={(event) => setShop(event.target.value)}>
                        <MenuItem value=""><em>Todos</em></MenuItem>
                        {visibleShops.map((option) => <MenuItem key={toId(option)}
value={toId(option)}>{option.name}</MenuItem>)}
                      </Select>
                    </FormControl>
                    <FormControl>
                      <InputLabel shrink>Producto / SKU</InputLabel>
                      <Select label="Producto / SKU"
displayEmpty
value={product}
disabled={loadingCatalogs}
onChange={(event) => setProduct(event.target.value)}>
                        <MenuItem value=""><em>Todos</em></MenuItem>
                        {products.map((option) => <MenuItem key={toId(option)}
value={toId(option)}>{option.displayName || option.name} · {option.internalProductNumber}</MenuItem>)}
                      </Select>
                    </FormControl>
                    <FormControl>
                      <InputLabel shrink>Mercaderista</InputLabel>
                      <Select label="Mercaderista"
displayEmpty
value={merchandiser}
disabled={loadingCatalogs}
onChange={(event) => setMerchandiser(event.target.value)}>
                        <MenuItem value=""><em>Todos</em></MenuItem>
                        {users.map((option) => <MenuItem key={toId(option)}
value={toId(option)}>{option.name} {option.surname}</MenuItem>)}
                      </Select>
                    </FormControl>
                  </Box>
                </Stack>
              </CardContent>
            </Card>

            <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', lg: '1.2fr 0.8fr' } }}>
              <Card>
                <CardContent>
                  <Stack spacing={2}>
                    <Box>
                      <Chip color="primary"
label="2"
size="small"
sx={{ mr: 1 }} />
                      <Typography component="span"
variant="h6">Elige la información</Typography>
                      <Typography color="text.secondary"
variant="body2"
sx={{ ml: 4 }}>
                        Puedes combinar varias fuentes en el mismo archivo.
                      </Typography>
                    </Box>
                    <FormGroup sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' } }}>
                      {reportOptions.map((option) => (
                        <Paper key={option.id}
variant="outlined"
sx={{ p: 1.25, borderColor: reportTypes.includes(option.id) ? 'primary.main' : 'divider', borderRadius: 2 }}>
                          <FormControlLabel
                            control={<Checkbox checked={reportTypes.includes(option.id)}
onChange={() => updateSelection(option.id, reportTypes, setReportTypes)} />}
                            label={<Box><Typography variant="subtitle2">{option.id}</Typography><Typography color="text.secondary"
variant="caption">{option.description}</Typography></Box>}
                            sx={{ m: 0, alignItems: 'flex-start' }}
                          />
                        </Paper>
                      ))}
                    </FormGroup>
                  </Stack>
                </CardContent>
              </Card>

              <Card>
                <CardContent>
                  <Stack spacing={2}>
                    <Box>
                      <Chip color="primary"
label="3"
size="small"
sx={{ mr: 1 }} />
                      <Typography component="span"
variant="h6">Organiza la salida</Typography>
                    </Box>
                    <Box>
                      <Typography variant="subtitle2"
sx={{ mb: 0.5 }}>Medidas incluidas</Typography>
                      <FormGroup row>
                        {['Unidades', 'Valores en pesos', 'Porcentajes e indicadores'].map((option) => (
                          <FormControlLabel key={option}
control={<Checkbox checked={measures.includes(option)}
onChange={() => updateSelection(option, measures, setMeasures)} />}
label={option} />
                        ))}
                      </FormGroup>
                    </Box>
                    <FormControl>
                      <InputLabel>Nivel de detalle</InputLabel>
                      <Select label="Nivel de detalle"
value={detail}
onChange={(event) => setDetail(event.target.value)}>
                        {Object.entries(detailLabels).map(([value, label]) => <MenuItem key={value}
value={value}>{label}</MenuItem>)}
                      </Select>
                    </FormControl>
                    <FormControl>
                      <InputLabel>Organización del archivo</InputLabel>
                      <Select label="Organización del archivo"
value={sheetLayout}
onChange={(event) => setSheetLayout(event.target.value)}>
                        {Object.entries(layoutLabels).map(([value, label]) => <MenuItem key={value}
value={value}>{label}</MenuItem>)}
                      </Select>
                    </FormControl>
                    <FormControl>
                      <InputLabel>Presentación</InputLabel>
                      <Select label="Presentación"
value={presentation}
onChange={(event) => setPresentation(event.target.value)}>
                        {Object.entries(presentationLabels).map(([value, label]) => <MenuItem key={value}
value={value}>{label}</MenuItem>)}
                      </Select>
                    </FormControl>
                  </Stack>
                </CardContent>
              </Card>
            </Box>

            <Card>
              <CardContent>
                <Stack spacing={2}>
                  <Box>
                    <Typography variant="h6">Vista previa</Typography>
                    <Typography color="text.secondary"
variant="body2">Resultados obtenidos desde las órdenes del API</Typography>
                  </Box>
                  <Paper variant="outlined"
sx={{ p: 2 }}>
                    <Stack alignItems="center"
direction="row"
justifyContent="space-between"
flexWrap="wrap"
gap={1}>
                      <Box>
                        <Typography fontWeight={600}>reporte_mercaderistas.xlsx</Typography>
                        <Typography color="text.secondary"
variant="caption">Incluye la hoja “Resumen del reporte”</Typography>
                      </Box>
                      <Chip color={reportData ? 'success' : 'default'}
label={reportData ? `${reportData.rows.length.toLocaleString('es-CO')} filas` : 'Sin consultar'}
variant="outlined" />
                    </Stack>
                  </Paper>
                  <Stack direction="row"
flexWrap="wrap"
gap={1}>
                    {reportTypes.map((type) => <Chip key={type}
color="primary"
label={type}
variant="outlined" />)}
                  </Stack>
                  {reportData && reportData.rows.length > 0 && (
                    <>
                      {!reportData.realSalesAvailable && reportTypes.includes('Ventas reales') && (
                        <Alert severity="warning">
                          No se encontraron ventas reales guardadas para el rango exacto seleccionado.
                        </Alert>
                      )}
                      {reportData.realSalesAvailable && (presentation === 'period' || detail === 'merchandiser' || merchandiser) && reportTypes.includes('Ventas reales') && (
                        <Alert severity="info">
                          Las ventas reales se guardan por local y rango completo; no se pueden desglosar por día o mercaderista.
                        </Alert>
                      )}
                      <Box sx={{ overflowX: 'auto' }}>
                        <Table size="small">
                          <TableHead>
                            <TableRow>{outputHeaders.map((column) => <TableCell key={column.key}>{column.label}</TableCell>)}</TableRow>
                          </TableHead>
                          <TableBody>
                            {outputRows.slice(0, 10).map((row, rowIndex) => (
                              <TableRow key={rowIndex}>
                                {outputHeaders.map(({ label }) => {
                                  const value = row[label];
                                  return (
                                    <TableCell key={label}>
                                      {typeof value === 'number' ? value.toLocaleString('es-CO', { maximumFractionDigits: 2 }) : value}
                                    </TableCell>
                                  );
                                })}
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </Box>
                      {outputRows.length > 10 && (
                        <Typography color="text.secondary"
variant="caption">
                          Vista previa de 10 filas; el Excel incluye las {outputRows.length.toLocaleString('es-CO')} filas.
                        </Typography>
                      )}
                    </>
                  )}
                  {reportData && reportData.rows.length === 0 && (
                    <Alert severity="info">La consulta terminó correctamente, pero no hay órdenes en este rango con esos filtros.</Alert>
                  )}
                  <Stack alignItems={{ xs: 'stretch', sm: 'center' }}
direction={{ xs: 'column', sm: 'row' }}
justifyContent="space-between"
spacing={2}>
                    <Typography color="text.secondary"
variant="body2">
                      Filtros: {startDate} — {endDate} · {selectedPlatform} · {selectedCity} · {detailLabels[detail]}
                    </Typography>
                    <Button disabled={!reportTypes.length || loadingReport || loadingCatalogs}
onClick={generateWorkbook}
startIcon={<DownloadOutlinedIcon />}
variant="contained">
                      {loadingReport ? 'Consultando y generando…' : 'Consultar y descargar Excel'}
                    </Button>
                  </Stack>
                </Stack>
              </CardContent>
            </Card>

            <Alert severity="info">
              <strong>Pendiente:</strong> las exportaciones grandes todavía se generan en la solicitud actual; el procesamiento en segundo plano y su notificación requieren un flujo de trabajos en el API.
            </Alert>

            <Card>
              <CardContent>
                <Stack spacing={2}>
                  <Box>
                    <Typography variant="h6">Diccionario de datos</Typography>
                    <Typography color="text.secondary"
variant="body2">
                      Definiciones de los campos que consulta este reporte.
                    </Typography>
                  </Box>
                  <Box sx={{ overflowX: 'auto' }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Campo / indicador</TableCell>
                          <TableCell>Definición</TableCell>
                          <TableCell>Unidad</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {[
                          ['Unidades de ventas (VENT)', 'Ventas calculadas a partir del inventario inicial, averías, recibidos e inventario del siguiente registro.', 'Unidades'],
                          ['Valor de ventas', 'VENT × precio de venta del detalle de orden.', 'COP'],
                          ['Averías (AVER)', 'Cantidad registrada como averiada.', 'Unidades'],
                          ['Lote (LOTE)', 'Cantidad numérica registrada en el campo LOTE del detalle de orden.', 'Unidades'],
                          ['% averías sobre ventas', 'Valor de averías ÷ valor de ventas × 100.', 'Porcentaje'],
                          ['Pedido y recibido (PEDI / RECI)', 'Cantidades solicitadas y recibidas; recibido % = RECI ÷ PEDI × 100.', 'Unidades / COP'],
                          ['Pedido real (PEDI_REAL)', 'Cantidad de pedido real registrada por la orden.', 'Unidades / COP'],
                          ['Ventas reales', 'Cantidad reportada en la captura de ventas reales del local para las fechas exactas.', 'Unidades']
                        ].map(([field, definition, unit]) => (
                          <TableRow key={field}>
                            <TableCell>{field}</TableCell>
                            <TableCell>{definition}</TableCell>
                            <TableCell>{unit}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Stack>
        </Container>
      </Box>
      <Snackbar open={Boolean(notification)}
autoHideDuration={6000}
onClose={() => setNotification('')}
message={notification} />
    </>
  );
};

Page.getLayout = (page) => <DashboardLayout>{page}</DashboardLayout>;

export default Page;
