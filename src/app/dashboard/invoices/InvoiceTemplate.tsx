import { Page, Text, View, Document, StyleSheet, Image, Font } from '@react-pdf/renderer'
import { COMPANY_INFO, BRAND_COLORS } from '@/lib/constants'

// Create styles
const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 10,
    fontFamily: 'Helvetica',
    color: '#333',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 40,
  },
  logo: {
    width: 150,
  },
  companyInfo: {
    textAlign: 'right',
    color: BRAND_COLORS.navy,
  },
  title: {
    fontSize: 24,
    color: BRAND_COLORS.navy,
    marginBottom: 20,
    fontWeight: 'bold',
  },
  detailsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 30,
  },
  billTo: {
    flex: 1,
  },
  invoiceMeta: {
    flex: 1,
    textAlign: 'right',
  },
  label: {
    color: BRAND_COLORS.teal,
    fontWeight: 'bold',
    marginBottom: 4,
    textTransform: 'uppercase',
    fontSize: 8,
  },
  table: {
    display: 'table' as any,
    width: 'auto',
    borderStyle: 'solid',
    borderColor: '#eee',
    borderWidth: 0,
    borderBottomWidth: 1,
    marginBottom: 20,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: BRAND_COLORS.navy,
    color: '#fff',
    fontWeight: 'bold',
    padding: 8,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomColor: '#eee',
    borderBottomWidth: 1,
    padding: 8,
  },
  colDescription: { width: '50%' },
  colQty: { width: '10%', textAlign: 'center' },
  colPrice: { width: '20%', textAlign: 'right' },
  colTotal: { width: '20%', textAlign: 'right' },
  
  totalsContainer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 20,
  },
  totalsBox: {
    width: '40%',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  totalBold: {
    fontWeight: 'bold',
    color: BRAND_COLORS.navy,
    fontSize: 12,
    borderTopWidth: 2,
    borderTopColor: BRAND_COLORS.navy,
    paddingTop: 8,
    marginTop: 8,
  },
  footer: {
    position: 'absolute',
    bottom: 30,
    left: 40,
    right: 40,
    textAlign: 'center',
    borderTopWidth: 1,
    borderTopColor: '#eee',
    paddingTop: 10,
    color: '#999',
    fontSize: 8,
  },
})

export const InvoiceTemplate = ({ invoice, logoPath }: { invoice: any, logoPath?: string }) => (
  <Document>
    <Page size="A4" style={styles.page}>
      {/* Header with Logo and Company Info */}
      <View style={styles.header}>
        <Image src={logoPath || "/logo_text.jpg"} style={styles.logo} />
        <View style={styles.companyInfo}>
          <Text style={{ fontWeight: 'bold' }}>{COMPANY_INFO.name}</Text>
          <Text>{COMPANY_INFO.address}</Text>
          <Text>{COMPANY_INFO.zipCode} {COMPANY_INFO.city}</Text>
          <Text>{COMPANY_INFO.country}</Text>
          <Text>{COMPANY_INFO.website}</Text>
        </View>
      </View>

      <Text style={styles.title}>FACTUUR</Text>

      {/* Bill To and Invoice Details */}
      <View style={styles.detailsContainer}>
        <View style={styles.billTo}>
          <Text style={styles.label}>Factureren aan:</Text>
          {invoice.customers?.type === 'business' && invoice.customers?.company ? (
            <>
              <Text style={{ fontWeight: 'bold', fontSize: 11 }}>{invoice.customers.company}</Text>
              <Text style={{ marginBottom: 2 }}>T.a.v. {invoice.customers.name}</Text>
            </>
          ) : (
            <Text style={{ fontWeight: 'bold', fontSize: 11 }}>{invoice.customers?.name}</Text>
          )}
          <Text>{invoice.customers?.address}</Text>
          <Text>{invoice.customers?.zip_code} {invoice.customers?.city}</Text>
          <Text>{invoice.customers?.country}</Text>
        </View>
        <View style={styles.invoiceMeta}>
          <View style={{ marginBottom: 8 }}>
            <Text style={styles.label}>Factuurnummer:</Text>
            <Text style={{ fontSize: 11, fontWeight: 'bold' }}>{invoice.invoice_number}</Text>
          </View>
          <View style={{ marginBottom: 8 }}>
            <Text style={styles.label}>Datum:</Text>
            <Text>{new Date(invoice.date).toLocaleDateString('nl-NL')}</Text>
          </View>
          <View>
            <Text style={styles.label}>Vervaldatum:</Text>
            <Text>{new Date(invoice.due_date).toLocaleDateString('nl-NL')}</Text>
          </View>
        </View>
      </View>

      {/* Items Table */}
      <View style={styles.table}>
        <View style={styles.tableHeader}>
          <Text style={styles.colDescription}>Omschrijving</Text>
          <Text style={styles.colQty}>Aantal</Text>
          <Text style={styles.colPrice}>Prijs p.s.</Text>
          <Text style={styles.colTotal}>Totaal</Text>
        </View>
        {invoice.invoice_items?.map((item: any, i: number) => (
          <View key={i} style={styles.tableRow}>
            <Text style={styles.colDescription}>{item.description}</Text>
            <Text style={styles.colQty}>{Number(item.quantity)}</Text>
            <Text style={styles.colPrice}>€ {Number(item.unit_price).toFixed(2)}</Text>
            <Text style={styles.colTotal}>€ {Number(item.total_price_excl_vat).toFixed(2)}</Text>
          </View>
        ))}
      </View>

      {/* Totals */}
      <View style={styles.totalsContainer}>
        <View style={styles.totalsBox}>
          <View style={styles.totalRow}>
            <Text>Subtotaal:</Text>
            <Text>€ {Number(invoice.total_amount_excl_vat).toFixed(2)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text>
              {invoice.vat_type === 'exempt' ? 'BTW (Vrijgesteld):' : 
               invoice.vat_type === 'incl_9' ? 'BTW (9%):' : 
               'BTW (21%):'}
            </Text>
            <Text>€ {Number(invoice.vat_amount).toFixed(2)}</Text>
          </View>
          <View style={[styles.totalRow, styles.totalBold]}>
            <Text>Totaal:</Text>
            <Text>€ {Number(invoice.total_amount_incl_vat).toFixed(2)}</Text>
          </View>
        </View>
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <Text>
          {COMPANY_INFO.name} | KvK: {COMPANY_INFO.kvk} | BTW: {COMPANY_INFO.btw} | IBAN: {COMPANY_INFO.iban}
        </Text>
        <Text style={{ marginTop: 4 }}>
          Betalingstermijn is 14 dagen. Bedankt voor de samenwerking!
        </Text>
      </View>
    </Page>
  </Document>
)
