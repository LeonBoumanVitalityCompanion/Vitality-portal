import { Page, Text, View, Document, StyleSheet, Image, Font } from '@react-pdf/renderer'
import { COMPANY_INFO, BRAND_COLORS } from '@/lib/constants'

// Reuse styles from InvoiceTemplate but maybe adjust some labels
const styles = StyleSheet.create({
  page: { padding: 40, fontSize: 10, fontFamily: 'Helvetica', color: '#333' },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 40 },
  logo: { width: 150 },
  companyInfo: { textAlign: 'right', color: BRAND_COLORS.navy },
  title: { fontSize: 24, color: BRAND_COLORS.teal, marginBottom: 20, fontWeight: 'bold' },
  detailsContainer: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 30 },
  billTo: { flex: 1 },
  quoteMeta: { flex: 1, textAlign: 'right' },
  label: { color: BRAND_COLORS.teal, fontWeight: 'bold', marginBottom: 4, textTransform: 'uppercase', fontSize: 8 },
  table: { display: 'table' as any, width: 'auto', borderStyle: 'solid', borderColor: '#eee', borderWidth: 0, borderBottomWidth: 1, marginBottom: 20 },
  tableHeader: { flexDirection: 'row', backgroundColor: BRAND_COLORS.teal, color: '#fff', fontWeight: 'bold', padding: 8 },
  tableRow: { flexDirection: 'row', borderBottomColor: '#eee', borderBottomWidth: 1, padding: 8 },
  colDescription: { width: '50%' },
  colQty: { width: '10%', textAlign: 'center' },
  colPrice: { width: '20%', textAlign: 'right' },
  colTotal: { width: '20%', textAlign: 'right' },
  totalsContainer: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 20 },
  totalsBox: { width: '40%' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  totalBold: { fontWeight: 'bold', color: BRAND_COLORS.teal, fontSize: 12, borderTopWidth: 2, borderTopColor: BRAND_COLORS.teal, paddingTop: 8, marginTop: 8 },
  footer: { position: 'absolute', bottom: 30, left: 40, right: 40, textAlign: 'center', borderTopWidth: 1, borderTopColor: '#eee', paddingTop: 10, color: '#999', fontSize: 8 },
})

export const QuoteTemplate = ({ quote }: { quote: any }) => (
  <Document>
    <Page size="A4" style={styles.page}>
      <View style={styles.header}>
        <Image src="/logo_text.jpg" style={styles.logo} />
        <View style={styles.companyInfo}>
          <Text style={{ fontWeight: 'bold' }}>{COMPANY_INFO.name}</Text>
          <Text>{COMPANY_INFO.address}</Text>
          <Text>{COMPANY_INFO.zipCode} {COMPANY_INFO.city}</Text>
          <Text>{COMPANY_INFO.country}</Text>
          <Text>{COMPANY_INFO.website}</Text>
        </View>
      </View>

      <Text style={styles.title}>OFFERTE</Text>

      <View style={styles.detailsContainer}>
        <View style={styles.billTo}>
          <Text style={styles.label}>Offerte voor:</Text>
          {quote.customers?.type === 'business' && quote.customers?.company ? (
            <>
              <Text style={{ fontWeight: 'bold', fontSize: 11 }}>{quote.customers.company}</Text>
              <Text style={{ marginBottom: 2 }}>T.a.v. {quote.customers.name}</Text>
            </>
          ) : (
            <Text style={{ fontWeight: 'bold', fontSize: 11 }}>{quote.customers?.name}</Text>
          )}
          <Text>{quote.customers?.address}</Text>
          <Text>{quote.customers?.zip_code} {quote.customers?.city}</Text>
          <Text>{quote.customers?.country}</Text>
        </View>
        <View style={styles.quoteMeta}>
          <View style={{ marginBottom: 8 }}>
            <Text style={styles.label}>Offertenummer:</Text>
            <Text style={{ fontSize: 11, fontWeight: 'bold' }}>{quote.quote_number}</Text>
          </View>
          <View style={{ marginBottom: 8 }}>
            <Text style={styles.label}>Datum:</Text>
            <Text>{new Date(quote.date).toLocaleDateString('nl-NL')}</Text>
          </View>
          <View>
            <Text style={styles.label}>Geldig tot:</Text>
            <Text>{new Date(quote.valid_until).toLocaleDateString('nl-NL')}</Text>
          </View>
        </View>
      </View>

      <View style={styles.table}>
        <View style={styles.tableHeader}>
          <Text style={styles.colDescription}>Omschrijving</Text>
          <Text style={styles.colQty}>Aantal</Text>
          <Text style={styles.colPrice}>Prijs p.s.</Text>
          <Text style={styles.colTotal}>Totaal</Text>
        </View>
        {quote.quote_items?.map((item: any, i: number) => (
          <View key={i} style={styles.tableRow}>
            <Text style={styles.colDescription}>{item.description}</Text>
            <Text style={styles.colQty}>{Number(item.quantity)}</Text>
            <Text style={styles.colPrice}>€ {Number(item.unit_price).toFixed(2)}</Text>
            <Text style={styles.colTotal}>€ {Number(item.total_price_excl_vat).toFixed(2)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.totalsContainer}>
        <View style={styles.totalsBox}>
          <View style={styles.totalRow}>
            <Text>Subtotaal:</Text>
            <Text>€ {Number(quote.total_amount_excl_vat).toFixed(2)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text>
              {quote.vat_type === 'exempt' ? 'BTW (Vrijgesteld):' : 
               quote.vat_type === 'incl_9' ? 'BTW (9%):' : 
               'BTW (21%):'}
            </Text>
            <Text>€ {Number(quote.vat_amount).toFixed(2)}</Text>
          </View>
          <View style={[styles.totalRow, styles.totalBold]}>
            <Text>Totaal:</Text>
            <Text>€ {Number(quote.total_amount_incl_vat).toFixed(2)}</Text>
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        <Text>
          {COMPANY_INFO.name} | KvK: {COMPANY_INFO.kvk} | BTW: {COMPANY_INFO.btw} | IBAN: {COMPANY_INFO.iban}
        </Text>
        <Text style={{ marginTop: 4 }}>
          Deze offerte is 30 dagen geldig. We kijken uit naar uw reactie!
        </Text>
      </View>
    </Page>
  </Document>
)
