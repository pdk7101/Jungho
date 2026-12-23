package io.jungho.v17collector;
import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONObject;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.security.KeyStore;
import java.nio.charset.StandardCharsets;
final class Vault {
 private static final String ALIAS="v17_collector_aes_v1", PREF="v17_encrypted_credentials", STORE="AndroidKeyStore";
 private static SecretKey key(boolean create) throws Exception {
  KeyStore ks=KeyStore.getInstance(STORE);ks.load(null);
  if(ks.containsAlias(ALIAS))return (SecretKey)ks.getKey(ALIAS,null);
  if(!create)throw new IllegalStateException("NO_KEY");
  KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,STORE);
  g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
   .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
   .setRandomizedEncryptionRequired(true).setUserAuthenticationRequired(false).build());
  return g.generateKey();
 }
 static void save(Context c,String app,String secret,String collector)throws Exception {
  if(app.isEmpty()||secret.isEmpty()||app.length()>512||secret.length()>512||app.matches(".*\\s.*")||secret.matches(".*\\s.*")||!collector.matches("[a-f0-9]{64}"))throw new IllegalArgumentException("INVALID_KEYS");
  JSONObject payload=new JSONObject().put("app",app).put("secret",secret).put("collector",collector);
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key(true));
  byte[] ciphertext=cipher.doFinal(payload.toString().getBytes(StandardCharsets.UTF_8));
  if(!c.getSharedPreferences(PREF,0).edit().putString("iv",Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)).putString("data",Base64.encodeToString(ciphertext,Base64.NO_WRAP)).commit())throw new IllegalStateException("SAVE_FAILED");
 }
 static JSONObject read(Context c)throws Exception {
  var p=c.getSharedPreferences(PREF,0);String iv=p.getString("iv",null),data=p.getString("data",null);
  if(iv==null||data==null)throw new IllegalStateException("NOT_CONFIGURED");
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Base64.decode(iv,Base64.NO_WRAP)));
  return new JSONObject(new String(cipher.doFinal(Base64.decode(data,Base64.NO_WRAP)),StandardCharsets.UTF_8));
 }
 static boolean exists(Context c){return c.getSharedPreferences(PREF,0).contains("data");}
 static void clear(Context c)throws Exception {
  c.getSharedPreferences(PREF,0).edit().clear().commit();
  KeyStore ks=KeyStore.getInstance(STORE);ks.load(null);ks.deleteEntry(ALIAS);
 }
}
