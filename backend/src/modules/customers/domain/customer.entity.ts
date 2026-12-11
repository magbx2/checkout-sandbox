export interface Customer {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  createdAt: Date;
}

export interface CustomerUpsertInput {
  fullName: string;
  email: string;
  phone: string;
}
