using System.IO;
using System.Runtime.Serialization.Json;
using System.Text;
using System.Xml;

namespace GameAnything {
    public static class ConfigReader {
        public class Bundle<T> { public int revision; public Table<T>[] tables; }
        public class Table<T> { public string name; public T[] data; }
        public class Index { public int revision; public Sheet[] tables; }
        public class Sheet { public string name; }

        public static T[] Read<T>(string json, int revision, string sheet) {
            // Different sheets may use the same column name with different types.
            // Read only the index first, then bind the selected table to T.
            byte[] bytes = Encoding.UTF8.GetBytes(json);
            Index index;
            using (var stream = new MemoryStream(bytes))
                index = (Index)new DataContractJsonSerializer(typeof(Index)).ReadObject(stream);
            if (index == null || revision < 1 || index.revision != revision)
                throw new InvalidDataException("Unexpected revision");
            int position = -1;
            if (index.tables == null) throw new InvalidDataException("Missing tables");
            for (int i = 0; i < index.tables.Length; i++) {
                if (index.tables[i]?.name != sheet) continue;
                if (position >= 0) throw new InvalidDataException("Duplicate sheet");
                position = i;
            }
            if (position < 0) throw new InvalidDataException("No such sheet");
            using (var reader = JsonReaderWriterFactory.CreateJsonReader(bytes, XmlDictionaryReaderQuotas.Max)) {
                reader.MoveToContent();
                if (!reader.ReadToDescendant("tables") || !reader.ReadToDescendant("item"))
                    throw new InvalidDataException("Invalid table list");
                for (int i = 0; i < position; i++) reader.Skip();
                var table = (Table<T>)new DataContractJsonSerializer(typeof(Table<T>)).ReadObject(reader, false);
                if (table == null || table.name != sheet || table.data == null)
                    throw new InvalidDataException("Invalid table");
                return table.data;
            }
        }
    }
}
