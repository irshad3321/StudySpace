import mongoose from 'mongoose';

const goalAccessSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  user: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  authSession: { type: String, required: true },
  passwordVersion: { type: Number, required: true },
  expiresAt: { type: Date, required: true, expires: 0 }
});

export default mongoose.model('GoalAccess', goalAccessSchema);
