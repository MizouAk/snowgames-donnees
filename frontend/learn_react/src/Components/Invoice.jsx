import React, { useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import './Receipt.css';

const Invoice = ({ order, onClose, statusForDisplay }) => {
  const { user: authUser } = useAuth();
  const paperRef = useRef(null);

  const handleDownloadPDF = async () => {
    if (!paperRef.current) return;

    const el = paperRef.current;
    el.classList.add('receipt-paper--capture');

    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = (canvas.height * pdfW) / canvas.width;

      pdf.addImage(imgData, 'PNG', 0, 0, pdfW, pdfH);
      const displayNo = order.customer_order_seq ?? order.id;
      pdf.save(`Receipt-Order-${String(displayNo).padStart(5, '0')}.pdf`);
    } catch (err) {
      console.error('PDF error:', err);
      window.print();
    } finally {
      el.classList.remove('receipt-paper--capture');
    }
  };

  if (!order) return null;

  const clientName = order.user?.name || authUser?.name || 'Customer';

  const subtotal = order.items?.reduce((sum, item) =>
    sum + parseFloat(item.price) * item.quantity, 0) || 0;
  const tva = subtotal * 0.20;
  const total = subtotal + tva;

  return (
    <div className="receipt-overlay" onClick={onClose}>
      <div className="receipt-container" onClick={(e) => e.stopPropagation()}>

        {/* Toolbar */}
        <div className="receipt-toolbar no-print">
          <span className="toolbar-title">Receipt Preview</span>
          <div className="toolbar-btns">
            <button onClick={handleDownloadPDF} className="btn-print">Download PDF</button>
            <button onClick={onClose} className="btn-close-receipt">&#x2715;</button>
          </div>
        </div>

        {/* Receipt paper */}
        <div className="receipt-paper" ref={paperRef}>

          {/* Logo / Shop name */}
          <div className="rp-header">
            <div className="rp-logo-row">
              <div className="rp-logo-icon">SG</div>
              <div>
                <div className="rp-logo">SNOWGAMES</div>
                <div className="rp-tagline">PC Gaming Store</div>
              </div>
            </div>
            <div className="rp-contact-grid">
              <div className="rp-contact-item">✉ contact@example.com</div>
              <div className="rp-contact-item">☎ +212 XXX XXX XXX</div>
              <div className="rp-contact-item">📍 Morocco</div>
            </div>
          </div>

          {/* Receipt meta */}
          <div className="rp-meta">
            <div className="rp-meta-card">
              <span className="rp-meta-label">🧾 Order #</span>
              <span className="rp-meta-value">#{String(order.customer_order_seq ?? order.id).padStart(5, '0')}</span>
            </div>
            <div className="rp-meta-card">
              <span className="rp-meta-label">👤 Client</span>
              <span className="rp-meta-value"><strong>{clientName}</strong></span>
            </div>
            <div className="rp-meta-card">
              <span className="rp-meta-label">📅 Date</span>
              <span className="rp-meta-value">{new Date(order.created_at).toLocaleDateString('en-GB')}</span>
            </div>
            <div className="rp-meta-card">
              <span className="rp-meta-label">⏰ Time</span>
              <span className="rp-meta-value">{new Date(order.created_at).toLocaleTimeString('en-GB')}</span>
            </div>
            <div className="rp-meta-card">
              <span className="rp-meta-label">📞 Phone</span>
              <span className="rp-meta-value">{order.phone}</span>
            </div>
            <div className="rp-meta-card rp-meta-card-full">
              <span className="rp-meta-label">📍 Delivery</span>
              <span className="rp-meta-value rp-address-val">{order.address}</span>
            </div>
          </div>

          {/* Items header */}
          <div className="rp-items-head">
            <span className="col-desc">Item</span>
            <span className="col-qty">Qty</span>
            <span className="col-pu">Unit MAD</span>
            <span className="col-total">Total MAD</span>
          </div>

          {/* Items */}
          {order.items?.map((item, i) => {
            const lineTotal = parseFloat(item.price) * item.quantity;
            return (
              <div key={i} className="rp-item">
                <span className="col-desc rp-item-name">{item.product?.name}</span>
                <span className="col-qty">{item.quantity}</span>
                <span className="col-pu">{parseFloat(item.price).toFixed(2)}</span>
                <span className="col-total">{lineTotal.toFixed(2)}</span>
              </div>
            );
          })}

          {/* Totals */}
          <div className="rp-totals-card">
            <div className="rp-totals">
              <div className="rp-total-row">
                <span>Subtotal (excl. tax)</span>
                <span>{subtotal.toFixed(2)} MAD</span>
              </div>
              <div className="rp-total-row">
                <span>VAT (20%)</span>
                <span>{tva.toFixed(2)} MAD</span>
              </div>
            </div>

            <div className="rp-sep-thin"></div>

            <div className="rp-grand-total">
              <span>TOTAL (incl. tax)</span>
              <span>{total.toFixed(2)} MAD</span>
            </div>
          </div>

          {/* Payment */}
          <div className="rp-payment">
            <div className="rp-payment-row">
              <span>Payment method</span>
              <span className="rp-badge rp-badge-pay">Cash on delivery</span>
            </div>
            <div className="rp-total-row">
              <span>Order status</span>
              <span className="rp-badge rp-badge-status">
                {(statusForDisplay ?? order.status)?.toUpperCase()}
              </span>
            </div>
          </div>

          {/* Footer */}
          <div className="rp-footer">
            <p className="rp-thanks">Thank you for your trust!</p>
            <p className="rp-site">www.snowgames.ma</p>
            <p className="rp-generated">
              Receipt generated on {new Date().toLocaleDateString('en-GB')} at {new Date().toLocaleTimeString('en-GB')}
            </p>
          </div>

        </div>
      </div>
    </div>
  );
};

export default Invoice;
