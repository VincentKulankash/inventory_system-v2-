export interface PaymentMethod {
  payment_method_id: number;
  method_name: string;
}

export interface CreatePaymentMethodRequest {
  method_name: string;
}

export interface Paybill {
  paybill_id: number;
  paybill_name: string;
  paybill_number: string;
  payment_method_id: number;
}

export interface CreatePaybillRequest {
  paybill_name: string;
  paybill_number: string;
  payment_method_id: number;
}
